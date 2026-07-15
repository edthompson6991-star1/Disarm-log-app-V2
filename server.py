import json
import os
import datetime
import importlib
import mimetypes
import shutil
import base64
import hashlib
import hmac
import secrets
import threading
from io import BytesIO
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from http.cookies import SimpleCookie
from urllib.parse import urlparse, parse_qs

try:
    letter = importlib.import_module('reportlab.lib.pagesizes').letter
    styles = importlib.import_module('reportlab.lib.styles')
    getSampleStyleSheet = styles.getSampleStyleSheet
    ParagraphStyle = styles.ParagraphStyle
    inch = importlib.import_module('reportlab.lib.units').inch
    platypus = importlib.import_module('reportlab.platypus')
    SimpleDocTemplate = platypus.SimpleDocTemplate
    Paragraph = platypus.Paragraph
    Spacer = platypus.Spacer
    Table = platypus.Table
    TableStyle = platypus.TableStyle
    Image = platypus.Image
    colors = importlib.import_module('reportlab.lib.colors')
    HAS_REPORTLAB = True
except ImportError:
    letter = None
    getSampleStyleSheet = None
    ParagraphStyle = None
    inch = None
    SimpleDocTemplate = None
    Paragraph = None
    Spacer = None
    Table = None
    TableStyle = None
    Image = None
    colors = None
    HAS_REPORTLAB = False

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, 'data')
USERS_FILE = os.path.join(DATA_DIR, 'users.json')
SESSIONS_FILE = os.path.join(DATA_DIR, 'sessions.json')
SESSION_SECRET_FILE = os.path.join(DATA_DIR, 'session_secret.key')
SESSION_COOKIE_NAME = 'camera_disarm_session'
PASSWORD_ITERATIONS = 200000
SESSION_TTL_SECONDS = 60 * 60 * 8
SESSION_LOCK = threading.Lock()


def utc_now():
    return datetime.datetime.now(datetime.timezone.utc)

os.makedirs(DATA_DIR, exist_ok=True)


def load_session_secret():
    if os.path.exists(SESSION_SECRET_FILE):
        with open(SESSION_SECRET_FILE, 'r', encoding='utf-8') as handle:
            secret = handle.read().strip()
        if secret:
            return secret

    secret = secrets.token_urlsafe(48)
    with open(SESSION_SECRET_FILE, 'w', encoding='utf-8') as handle:
        handle.write(secret)
    return secret


SESSION_SECRET = load_session_secret()


def atomic_write_json(file_path, payload):
    temp_path = f'{file_path}.tmp'
    with open(temp_path, 'w', encoding='utf-8') as handle:
        json.dump(payload, handle, indent=2)
    os.replace(temp_path, file_path)


def load_json_file(file_path, default_value):
    if not os.path.exists(file_path):
        return default_value

    with open(file_path, 'r', encoding='utf-8') as handle:
        return json.load(handle)


def normalize_session_records(session_records):
    normalized_records = {}
    changed = False
    now = utc_now().timestamp()

    if isinstance(session_records, list):
        session_iterable = session_records
    elif isinstance(session_records, dict):
        session_iterable = [
            {'sessionId': key, **value}
            for key, value in session_records.items()
            if isinstance(value, dict)
        ]
        changed = True
    else:
        return {}, True

    for entry in session_iterable:
        if not isinstance(entry, dict):
            changed = True
            continue

        session_id = (entry.get('sessionId') or entry.get('sid') or '').strip()
        if not session_id:
            changed = True
            continue

        expires_at = float(entry.get('expiresAt') or 0)
        if expires_at and expires_at < now:
            changed = True
            continue

        normalized_records[session_id] = {
            'sessionId': session_id,
            'username': entry.get('username', ''),
            'role': entry.get('role', 'user'),
            'createdAt': entry.get('createdAt') or utc_now().isoformat(),
            'expiresAt': expires_at or (utc_now() + datetime.timedelta(seconds=SESSION_TTL_SECONDS)).timestamp(),
        }

    return normalized_records, changed


def sign_session_id(session_id, expires_at, username, role):
    expiry_text = str(int(expires_at))
    message = f'{session_id}.{expiry_text}.{username}.{role}'.encode('utf-8')
    signature = hmac.new(SESSION_SECRET.encode('utf-8'), message, hashlib.sha256).digest()
    return base64.urlsafe_b64encode(signature).decode('ascii').rstrip('=')


def build_session_token(session_id, expires_at, username, role):
    expiry_text = str(int(expires_at))
    signature = sign_session_id(session_id, expiry_text, username, role)
    return f'{session_id}.{expiry_text}.{signature}'


def parse_session_token(token):
    parts = token.split('.')
    if len(parts) != 3:
        return None

    session_id, expires_at_text, signature = parts
    try:
        expires_at = int(expires_at_text)
    except ValueError:
        return None

    return {
        'sessionId': session_id,
        'expiresAt': float(expires_at),
        'signature': signature,
    }


def normalize_session_token(token):
    parsed = parse_session_token(token)
    if parsed is None:
        return None

    return parsed


def load_session_store():
    session_records = load_json_file(SESSIONS_FILE, {})
    normalized_records, changed = normalize_session_records(session_records)
    if changed:
        atomic_write_json(SESSIONS_FILE, normalized_records)

    return normalized_records


def save_session_store(session_store):
    atomic_write_json(SESSIONS_FILE, session_store)


def hash_password(password, salt_hex=None):
    salt = bytes.fromhex(salt_hex) if salt_hex else secrets.token_bytes(16)
    password_hash = hashlib.pbkdf2_hmac(
        'sha256',
        password.encode('utf-8'),
        salt,
        PASSWORD_ITERATIONS,
    )
    return salt.hex(), password_hash.hex()


def build_user_record(username, password, role):
    salt_hex, password_hash = hash_password(password)
    return {
        'username': username,
        'passwordSalt': salt_hex,
        'passwordHash': password_hash,
        'passwordIterations': PASSWORD_ITERATIONS,
        'passwordScheme': 'pbkdf2_sha256',
        'role': role,
    }


def verify_password(entry, password):
    if 'passwordHash' in entry and 'passwordSalt' in entry:
        _, computed_hash = hash_password(password, entry['passwordSalt'])
        return hmac.compare_digest(computed_hash, entry.get('passwordHash', ''))

    legacy_password = entry.get('password')
    return legacy_password is not None and hmac.compare_digest(legacy_password, password)


def normalize_user_records(users):
    normalized_users = []
    changed = False

    for entry in users:
        if not isinstance(entry, dict):
            changed = True
            continue

        normalized = dict(entry)
        legacy_password = normalized.pop('password', None)
        if legacy_password is not None and ('passwordHash' not in normalized or 'passwordSalt' not in normalized):
            salt_hex, password_hash = hash_password(legacy_password)
            normalized['passwordSalt'] = salt_hex
            normalized['passwordHash'] = password_hash
            normalized['passwordIterations'] = PASSWORD_ITERATIONS
            normalized['passwordScheme'] = 'pbkdf2_sha256'
            changed = True

        normalized_users.append(normalized)

    return normalized_users, changed

if not os.path.exists(USERS_FILE):
    with open(USERS_FILE, 'w', encoding='utf-8') as handle:
        json.dump([build_user_record('Dragon', 'DKSTAdmin2026', 'superuser')], handle, indent=2)


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        parsed_path = urlparse(self.path)
        if parsed_path.path == '/health':
            self.handle_health_check()
            return

        if parsed_path.path == '/auth/bootstrap-status':
            self.handle_bootstrap_status()
            return

        if parsed_path.path == '/auth/session':
            self.handle_session()
            return

        if parsed_path.path == '/auth/users':
            self.handle_list_users()
            return

        if parsed_path.path == '/api/incidents/list':
            self.handle_list_incidents()
            return

        # Handle manifest file requests: /api/incidents/{id}/manifest/{format}
        if parsed_path.path.startswith('/api/incidents/') and '/manifest/' in parsed_path.path:
            self.handle_get_manifest()
            return

        if parsed_path.path == '/':
            self.path = '/index.html'
        return self.serve_static()

    def do_POST(self):
        parsed_path = urlparse(self.path)
        if parsed_path.path == '/auth/login':
            self.handle_login()
            return

        if parsed_path.path == '/auth/logout':
            self.handle_logout()
            return

        if parsed_path.path == '/auth/admin/setup':
            self.handle_admin_setup()
            return

        if parsed_path.path == '/auth/users/create':
            self.handle_create_user()
            return

        if parsed_path.path == '/auth/users/change-password':
            self.handle_change_password()
            return

        if parsed_path.path == '/auth/users/change-role':
            self.handle_change_role()
            return

        if parsed_path.path == '/api/incidents/save':
            self.handle_save_incident()
            return

        if parsed_path.path == '/api/incidents/delete':
            self.handle_delete_incident()
            return

        self.send_response(HTTPStatus.NOT_FOUND)
        self.end_headers()

    def handle_login(self):
        try:
            payload = self._read_json()
        except ValueError:
            self.send_json({'success': False, 'message': 'Invalid JSON payload.'}, status=400)
            return

        users = self._load_users()
        username = (payload.get('username') or '').strip()
        password = payload.get('password') or ''
        user = next((entry for entry in users if entry['username'] == username and verify_password(entry, password)), None)
        if user is None:
            self.send_json({'success': False, 'message': 'Invalid username or password.'}, status=401)
            return

        token = self._issue_session(user)
        self.send_json(
            {
                'success': True,
                'username': user['username'],
                'role': user.get('role', 'user'),
                'canCreateUsers': user['username'] == 'Dragon' and user.get('role') == 'superuser',
            },
            extra_headers={'Set-Cookie': self._build_session_cookie(token)},
        )

    def handle_logout(self):
        session = self._require_session(allow_anonymous=True)
        if session and session.get('token'):
            self._clear_session(session['token'])

        self.send_json(
            {'success': True, 'message': 'Signed out successfully.'},
            extra_headers={'Set-Cookie': self._build_session_cookie('', expired=True)},
        )

    def handle_bootstrap_status(self):
        users = self._load_users()
        self.send_json({'success': True, 'hasUsers': bool(users), 'needsSetup': not bool(users)})

    def handle_session(self):
        session = self._require_session()
        if session is None:
            return

        self.send_json(
            {
                'success': True,
                'username': session['username'],
                'role': session['role'],
                'canCreateUsers': session['username'] == 'Dragon' and session['role'] == 'superuser',
            }
        )

    def handle_list_users(self):
        session = self._require_dragon_superuser()
        if session is None:
            return

        users = self._load_users()
        self.send_json([{'username': entry['username'], 'role': entry.get('role', 'user')} for entry in users])

    def handle_health_check(self):
        self.send_json({
            'status': 'ok',
            'service': 'app',
            'port': 8000,
            'host': self.headers.get('Host', ''),
            'forwarded': {
                'forwarded': self.headers.get('Forwarded', ''),
                'for': self.headers.get('X-Forwarded-For', ''),
                'host': self.headers.get('X-Forwarded-Host', ''),
                'proto': self.headers.get('X-Forwarded-Proto', ''),
                'port': self.headers.get('X-Forwarded-Port', ''),
            },
        })

    def handle_admin_setup(self):
        try:
            payload = self._read_json()
        except ValueError:
            self.send_json({'success': False, 'message': 'Invalid JSON payload.'}, status=400)
            return

        username = (payload.get('username') or '').strip()
        password = payload.get('password') or ''
        confirm_password = payload.get('confirmPassword') or ''

        users = self._load_users()
        if users:
            self.send_json({'success': False, 'message': 'Initial setup is no longer available.'}, status=409)
            return

        if username != 'Dragon':
            self.send_json({'success': False, 'message': 'The initial Super User must be Dragon.'}, status=403)
            return

        if not username or not password:
            self.send_json({'success': False, 'message': 'Please provide a username and password.'}, status=400)
            return

        if password != confirm_password:
            self.send_json({'success': False, 'message': 'Passwords do not match.'}, status=400)
            return

        if any(entry['username'] == username for entry in users):
            self.send_json({'success': False, 'message': 'That username is already in use.'}, status=409)
            return

        users.append(build_user_record(username, password, 'superuser'))
        self._save_users(users)
        self.send_json({'success': True, 'message': 'Super User account created.'})

    def handle_create_user(self):
        try:
            payload = self._read_json()
        except ValueError:
            self.send_json({'success': False, 'message': 'Invalid JSON payload.'}, status=400)
            return

        username = (payload.get('username') or '').strip()
        password = payload.get('password') or ''
        confirm_password = payload.get('confirmPassword') or ''
        session = self._require_dragon_superuser()
        if session is None:
            return

        if not username or not password:
            self.send_json({'success': False, 'message': 'Please provide a username and password.'}, status=400)
            return

        if password != confirm_password:
            self.send_json({'success': False, 'message': 'Passwords do not match.'}, status=400)
            return

        users = self._load_users()
        if any(entry['username'] == username for entry in users):
            self.send_json({'success': False, 'message': 'That username is already in use.'}, status=409)
            return

        users.append(build_user_record(username, password, 'user'))
        self._save_users(users)
        self.send_json({'success': True, 'message': 'User account created.'})

    def handle_change_password(self):
        try:
            payload = self._read_json()
        except ValueError:
            self.send_json({'success': False, 'message': 'Invalid JSON payload.'}, status=400)
            return

        session = self._require_dragon_superuser()
        if session is None:
            return

        username = (payload.get('username') or '').strip()
        password = payload.get('password') or ''
        confirm_password = payload.get('confirmPassword') or ''

        if not username or not password:
            self.send_json({'success': False, 'message': 'Please provide an account and password.'}, status=400)
            return

        if password != confirm_password:
            self.send_json({'success': False, 'message': 'Passwords do not match.'}, status=400)
            return

        users = self._load_users()
        user_entry = next((entry for entry in users if entry['username'] == username), None)
        if user_entry is None:
            self.send_json({'success': False, 'message': 'User was not found.'}, status=404)
            return

        salt_hex, password_hash = hash_password(password)
        user_entry.pop('password', None)
        user_entry['passwordSalt'] = salt_hex
        user_entry['passwordHash'] = password_hash
        user_entry['passwordIterations'] = PASSWORD_ITERATIONS
        user_entry['passwordScheme'] = 'pbkdf2_sha256'
        self._save_users(users)
        self.send_json({'success': True, 'message': 'Password changed successfully.'})

    def handle_change_role(self):
        try:
            payload = self._read_json()
        except ValueError:
            self.send_json({'success': False, 'message': 'Invalid JSON payload.'}, status=400)
            return

        username = (payload.get('username') or '').strip()
        role = (payload.get('role') or '').strip().lower()
        employeeHireDate = (payload.get('employeeHireDate') or '').strip()
        hrSetupDate = (payload.get('hrSetupDate') or '').strip()
        originalCompanyRole = (payload.get('originalCompanyRole') or '').strip()
        dateAdvancedFromRole = (payload.get('dateAdvancedFromRole') or '').strip()
        seanApprovalStatus = (payload.get('seanApprovalStatus') or '').strip()
        approvalDate = (payload.get('approvalDate') or '').strip()
        approvedBy = (payload.get('approvedBy') or '').strip()

        if not username or role not in {'user', 'administrator', 'superuser'}:
            self.send_json({'success': False, 'message': 'Please select a valid account and role.'}, status=400)
            return

        session = self._require_dragon_superuser()
        if session is None:
            return

        users = self._load_users()

        user_entry = next((entry for entry in users if entry['username'] == username), None)
        if user_entry is None:
            self.send_json({'success': False, 'message': 'User was not found.'}, status=404)
            return

        if user_entry['username'] == requester and role == 'user':
            admin_count = sum(1 for entry in users if entry.get('role') == 'superuser')
            if admin_count <= 1:
                self.send_json({'success': False, 'message': 'At least one Super User account must remain.'}, status=400)
                return

        user_entry['role'] = role
        # Store additional user information
        if employeeHireDate:
            user_entry['employeeHireDate'] = employeeHireDate
        if hrSetupDate:
            user_entry['hrSetupDate'] = hrSetupDate
        if originalCompanyRole:
            user_entry['originalCompanyRole'] = originalCompanyRole
        if dateAdvancedFromRole:
            user_entry['dateAdvancedFromRole'] = dateAdvancedFromRole
        if seanApprovalStatus:
            user_entry['seanApprovalStatus'] = seanApprovalStatus
        if approvalDate:
            user_entry['approvalDate'] = approvalDate
        if approvedBy:
            user_entry['approvedBy'] = approvedBy

        self._save_users(users)
        self.send_json({'success': True, 'message': 'Role changed successfully.'})

    def handle_save_incident(self):
        session = self._require_session()
        if session is None:
            return

        try:
            payload = self._read_json()
        except ValueError:
            self.send_json({'success': False, 'message': 'Invalid JSON payload.'}, status=400)
            return

        incident_id = (payload.get('incidentId') or '').strip()
        unit_number = (payload.get('unitNumber') or '').strip()
        reason = (payload.get('reason') or '').strip()
        disarm_date = (payload.get('disarmDate') or '').strip()
        disarmed_by = (payload.get('disarmedBy') or '').strip()
        note_description = (payload.get('noteDescription') or '').strip()
        save_location = (payload.get('saveLocation') or 'default').strip()
        incident_details = payload.get('incidentDetails') or {}
        attachments = payload.get('attachments') or []

        if not incident_id or not unit_number:
            self.send_json({'success': False, 'message': 'Missing incident ID or unit number.'}, status=400)
            return

        # Create the incident folder structure: documents/incident/{incident_id}
        incident_dir = os.path.join(BASE_DIR, 'documents', 'incident', incident_id)
        
        try:
            os.makedirs(incident_dir, exist_ok=True)
            
            # Create a manifest file with full incident information
            manifest = {
                'incidentId': incident_id,
                'unitNumber': unit_number,
                'reason': reason,
                'disarmDate': disarm_date,
                'disarmedBy': disarmed_by,
                'noteDescription': note_description,
                'saveLocation': save_location,
                'savedAt': datetime.datetime.now().isoformat(),
                'savedBy': session['username'],
                'incidentDetails': incident_details,
                'attachments': attachments,
            }
            manifest_path = os.path.join(incident_dir, 'manifest.json')
            with open(manifest_path, 'w', encoding='utf-8') as handle:
                json.dump(manifest, handle, indent=2)
            
            folder_path = f'documents/incident/{incident_id}'
            self.send_json({
                'success': True,
                'message': 'Incident report saved successfully.',
                'folderPath': folder_path,
                'incidentId': incident_id,
            })
        except Exception as error:
            self.send_json({'success': False, 'message': f'Error creating incident folder: {str(error)}'}, status=500)

    def handle_list_incidents(self):
        session = self._require_session()
        if session is None:
            return

        incident_base_dir = os.path.join(BASE_DIR, 'documents', 'incident')
        
        if not os.path.exists(incident_base_dir):
            self.send_json({'success': True, 'incidents': []})
            return
        
        try:
            incidents = []
            for incident_id in os.listdir(incident_base_dir):
                incident_path = os.path.join(incident_base_dir, incident_id)
                
                # Only include directories
                if not os.path.isdir(incident_path):
                    continue
                
                # Try to read manifest.json
                manifest_path = os.path.join(incident_path, 'manifest.json')
                incident_info = {'id': incident_id, 'folderPath': f'documents/incident/{incident_id}', 'files': []}
                
                if os.path.exists(manifest_path):
                    try:
                        with open(manifest_path, 'r', encoding='utf-8') as handle:
                            manifest = json.load(handle)
                            incident_info.update(manifest)
                    except Exception:
                        pass

                if session.get('username') != 'Dragon' and incident_info.get('savedBy') != session['username']:
                    continue
                
                # List files in the incident folder
                try:
                    for filename in os.listdir(incident_path):
                        file_path = os.path.join(incident_path, filename)
                        if os.path.isfile(file_path):
                            file_size = os.path.getsize(file_path)
                            file_modified = os.path.getmtime(file_path)
                            incident_info['files'].append({
                                'name': filename,
                                'size': file_size,
                                'modified': file_modified,
                            })
                except Exception:
                    pass
                
                incidents.append(incident_info)
            
            # Sort by saved date (newest first)
            incidents.sort(key=lambda x: x.get('savedAt', ''), reverse=True)
            
            self.send_json({'success': True, 'incidents': incidents})
        except Exception as error:
            self.send_json({'success': False, 'message': f'Error listing incidents: {str(error)}'}, status=500)

    def handle_delete_incident(self):
        session = self._require_dragon_superuser()
        if session is None:
            return

        try:
            payload = self._read_json()
        except ValueError:
            self.send_json({'success': False, 'message': 'Invalid JSON payload.'}, status=400)
            return

        incident_id = (payload.get('incidentId') or '').strip()
        if not incident_id:
            self.send_json({'success': False, 'message': 'Missing incident ID.'}, status=400)
            return

        incident_base_dir = os.path.join(BASE_DIR, 'documents', 'incident')
        incident_dir = os.path.normpath(os.path.join(incident_base_dir, incident_id))
        base_dir_real = os.path.realpath(incident_base_dir)
        incident_dir_real = os.path.realpath(incident_dir)

        if os.path.commonpath([base_dir_real, incident_dir_real]) != base_dir_real:
            self.send_json({'success': False, 'message': 'Invalid incident ID.'}, status=400)
            return

        if not os.path.isdir(incident_dir_real):
            self.send_json({'success': False, 'message': 'Saved incident report not found.'}, status=404)
            return

        try:
            shutil.rmtree(incident_dir_real)
            self.send_json({'success': True, 'message': 'Saved incident report deleted successfully.'})
        except Exception as error:
            self.send_json({'success': False, 'message': f'Error deleting incident report: {str(error)}'}, status=500)

    def handle_get_manifest(self):
        session = self._require_session()
        if session is None:
            return

        # Parse URL: /api/incidents/{incident_id}/manifest/{format}
        path_parts = self.path.split('/')
        try:
            incidents_index = path_parts.index('incidents')
            incident_id = path_parts[incidents_index + 1]
            manifest_index = path_parts.index('manifest')
            file_format = path_parts[manifest_index + 1].split('?')[0]  # Remove query params
        except (ValueError, IndexError):
            self.send_error(400, 'Invalid manifest request path')
            return

        incident_dir = os.path.join(BASE_DIR, 'documents', 'incident', incident_id)
        manifest_path = os.path.join(incident_dir, 'manifest.json')

        if not os.path.exists(manifest_path):
            self.send_error(404, 'Manifest not found')
            return

        if session.get('username') != 'Dragon':
            try:
                with open(manifest_path, 'r', encoding='utf-8') as handle:
                    manifest_data = json.load(handle)
                if manifest_data.get('savedBy') != session['username']:
                    self.send_error(404, 'Manifest not found')
                    return
            except Exception:
                self.send_error(404, 'Manifest not found')
                return

        try:
            with open(manifest_path, 'r', encoding='utf-8') as handle:
                manifest_data = json.load(handle)

            if file_format == 'json':
                # Send JSON as downloadable file
                body = json.dumps(manifest_data, indent=2).encode('utf-8')
                self.send_response(HTTPStatus.OK)
                self.send_header('Content-Type', 'application/json; charset=utf-8')
                self.send_header('Content-Disposition', f'attachment; filename="incident-manifest-{incident_id}.json"')
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            elif file_format == 'pdf':
                self.send_manifest_pdf(manifest_data, incident_id)
            else:
                self.send_error(400, 'Invalid format. Use json or pdf')
        except Exception as error:
            self.send_error(500, f'Error reading manifest: {str(error)}')

    def send_manifest_pdf(self, manifest_data, incident_id):
        incident_details = manifest_data.get('incidentDetails') or {}
        suspects = incident_details.get('suspects') or []
        police_called = incident_details.get('policeCalled', False)
        attachments = manifest_data.get('attachments') or []

        if not HAS_REPORTLAB:
            # Fallback plain-text report
            lines = [
                'INCIDENT REPORT',
                '=' * 40,
                '',
                f"Incident ID:    {manifest_data.get('incidentId', 'N/A')}",
                f"Unit Number:    {manifest_data.get('unitNumber', 'N/A')}",
                f"Reason:         {manifest_data.get('reason', 'N/A')}",
                f"Date:           {manifest_data.get('disarmDate', 'N/A')}",
                f"Disarmed By:    {manifest_data.get('disarmedBy', 'N/A')}",
                f"Saved At:       {manifest_data.get('savedAt', 'N/A')}",
                '',
            ]
            if manifest_data.get('noteDescription'):
                lines += ['NOTES', '-' * 20, manifest_data['noteDescription'], '']
            if suspects:
                lines += ['SUSPECT DETAILS', '-' * 20]
                for idx, s in enumerate(suspects, 1):
                    lines.append(f"Suspect {idx}:")
                    lines.append(f"  Date:             {s.get('date', 'N/A')}")
                    lines.append(f"  Reported By:      {s.get('reportingPerson', 'N/A')}")
                    lines.append(f"  Gender:           {s.get('gender', 'N/A')}")
                    lines.append(f"  Height:           {s.get('height', 'N/A')}")
                    lines.append(f"  Weight:           {s.get('weight', 'N/A')}")
                    lines.append(f"  Complexion:       {s.get('complexion', 'N/A')}")
                    lines.append(f"  Clothing:         {s.get('clothesDescription', 'N/A')}")
                    lines.append('')
            if police_called:
                contacts = incident_details.get('contacts') or []
                lines += [
                    'POLICE RESPONSE', '-' * 20,
                    f"Called At:        {incident_details.get('policeCalledAt', 'N/A')}",
                    f"Arrived At:       {incident_details.get('policeArrivedAt', 'N/A')}",
                    f"Left At:          {incident_details.get('policeLeftAt', 'N/A')}",
                    f"Incident Number:  {incident_details.get('incidentNumber', 'N/A')}",
                    f"Contact 1:        {contacts[0] if len(contacts) > 0 else 'N/A'}",
                    f"Contact 2:        {contacts[1] if len(contacts) > 1 else 'N/A'}",
                    f"Contact 3:        {contacts[2] if len(contacts) > 2 else 'N/A'}",
                    '',
                ]
            if incident_details.get('detailNotes'):
                lines += ['INCIDENT NOTES', '-' * 20, incident_details['detailNotes'], '']
            if attachments:
                lines += ['ATTACHMENTS', '-' * 20]
                for att in attachments:
                    lines.append(f"  {att.get('name', 'Unknown')}")
                lines.append('')

            text_content = '\n'.join(lines)
            self.send_response(HTTPStatus.OK)
            self.send_header('Content-type', 'text/plain; charset=utf-8')
            self.send_header('Content-Disposition', f'inline; filename="incident-report-{incident_id}.txt"')
            self.end_headers()
            self.wfile.write(text_content.encode('utf-8'))
            return

        try:
            # Helper to safely convert values to strings
            def safe_str(value):
                if value is None:
                    return 'N/A'
                return str(value).strip() or 'N/A'

            pdf_buffer = BytesIO()
            doc = SimpleDocTemplate(
                pdf_buffer,
                pagesize=letter,
                leftMargin=0.5 * inch,
                rightMargin=0.5 * inch,
                topMargin=0.5 * inch,
                bottomMargin=0.5 * inch,
            )
            story = []
            styles = getSampleStyleSheet()

            title_style = ParagraphStyle(
                'ReportTitle',
                parent=styles['Heading1'],
                fontSize=20,
                textColor=colors.HexColor('#14213d'),
                spaceAfter=6,
                alignment=1,  # CENTER
            )
            section_style = ParagraphStyle(
                'SectionHeading',
                parent=styles['Heading2'],
                fontSize=12,
                textColor=colors.HexColor('#14213d'),
                spaceBefore=12,
                spaceAfter=4,
            )

            col_w = [1.5 * inch, 4.25 * inch]
            table_style_base = TableStyle([
                ('BACKGROUND', (0, 0), (0, -1), colors.HexColor('#f1f5f9')),
                ('TEXTCOLOR', (0, 0), (-1, -1), colors.black),
                ('ALIGN', (0, 0), (0, -1), 'LEFT'),
                ('ALIGN', (1, 0), (1, -1), 'LEFT'),
                ('VALIGN', (0, 0), (-1, -1), 'TOP'),
                ('FONTNAME', (0, 0), (0, -1), 'Helvetica-Bold'),
                ('FONTNAME', (1, 0), (1, -1), 'Helvetica'),
                ('FONTSIZE', (0, 0), (-1, -1), 8),
                ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
                ('TOPPADDING', (0, 0), (-1, -1), 6),
                ('LEFTPADDING', (0, 0), (-1, -1), 6),
                ('RIGHTPADDING', (0, 0), (-1, -1), 6),
                ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#cbd5e1')),
            ])

            # Title
            story.append(Paragraph('INCIDENT REPORT', title_style))
            story.append(Spacer(1, 0.1 * inch))

            # Core details
            story.append(Paragraph('Incident Details', section_style))
            core_rows = [
                [Paragraph('<b>Incident ID:</b>', styles['Normal']), Paragraph(safe_str(manifest_data.get('incidentId')), styles['Normal'])],
                [Paragraph('<b>Unit Number:</b>', styles['Normal']), Paragraph(safe_str(manifest_data.get('unitNumber')), styles['Normal'])],
                [Paragraph('<b>Reason:</b>', styles['Normal']), Paragraph(safe_str(manifest_data.get('reason')), styles['Normal'])],
                [Paragraph('<b>Date:</b>', styles['Normal']), Paragraph(safe_str(manifest_data.get('disarmDate')), styles['Normal'])],
                [Paragraph('<b>Disarmed By:</b>', styles['Normal']), Paragraph(safe_str(manifest_data.get('disarmedBy')), styles['Normal'])],
                [Paragraph('<b>Saved At:</b>', styles['Normal']), Paragraph(safe_str(manifest_data.get('savedAt')), styles['Normal'])],
            ]
            if manifest_data.get('noteDescription'):
                core_rows.append([Paragraph('<b>Notes:</b>', styles['Normal']), Paragraph(safe_str(manifest_data['noteDescription']), styles['Normal'])])
            
            core_table = Table(core_rows, colWidths=col_w)
            core_table.setStyle(table_style_base)
            story.append(core_table)
            story.append(Spacer(1, 0.15 * inch))

            # Incident / detail notes
            if incident_details.get('detailNotes'):
                story.append(Paragraph('Incident Notes', section_style))
                detail_rows = [[Paragraph('<b>Detail Notes:</b>', styles['Normal']), Paragraph(safe_str(incident_details['detailNotes']), styles['Normal'])]]
                detail_table = Table(detail_rows, colWidths=col_w)
                detail_table.setStyle(table_style_base)
                story.append(detail_table)
                story.append(Spacer(1, 0.15 * inch))

            # Suspect details
            if suspects:
                story.append(Paragraph('Suspect Details', section_style))
                for idx, suspect in enumerate(suspects, 1):
                    story.append(Paragraph(f'<b>Suspect {idx}</b>', styles['Normal']))
                    suspect_rows = [
                        [Paragraph('<b>Date:</b>', styles['Normal']), Paragraph(safe_str(suspect.get('date')), styles['Normal'])],
                        [Paragraph('<b>Reported By:</b>', styles['Normal']), Paragraph(safe_str(suspect.get('reportingPerson')), styles['Normal'])],
                        [Paragraph('<b>Gender:</b>', styles['Normal']), Paragraph(safe_str(suspect.get('gender')), styles['Normal'])],
                        [Paragraph('<b>Height:</b>', styles['Normal']), Paragraph(safe_str(suspect.get('height')), styles['Normal'])],
                        [Paragraph('<b>Weight:</b>', styles['Normal']), Paragraph(safe_str(suspect.get('weight')), styles['Normal'])],
                        [Paragraph('<b>Complexion:</b>', styles['Normal']), Paragraph(safe_str(suspect.get('complexion')), styles['Normal'])],
                        [Paragraph('<b>Clothing:</b>', styles['Normal']), Paragraph(safe_str(suspect.get('clothesDescription')), styles['Normal'])],
                    ]
                    suspect_table = Table(suspect_rows, colWidths=col_w)
                    suspect_table.setStyle(table_style_base)
                    story.append(suspect_table)
                    story.append(Spacer(1, 0.1 * inch))

            # Police response
            if police_called:
                story.append(Paragraph('Police Response', section_style))
                contacts = incident_details.get('contacts') or []
                police_rows = [
                    [Paragraph('<b>Police Called At:</b>', styles['Normal']), Paragraph(safe_str(incident_details.get('policeCalledAt')), styles['Normal'])],
                    [Paragraph('<b>Police Arrived At:</b>', styles['Normal']), Paragraph(safe_str(incident_details.get('policeArrivedAt')), styles['Normal'])],
                    [Paragraph('<b>Police Left At:</b>', styles['Normal']), Paragraph(safe_str(incident_details.get('policeLeftAt')), styles['Normal'])],
                    [Paragraph('<b>Incident Number:</b>', styles['Normal']), Paragraph(safe_str(incident_details.get('incidentNumber')), styles['Normal'])],
                    [Paragraph('<b>Contact 1:</b>', styles['Normal']), Paragraph(safe_str(contacts[0] if len(contacts) > 0 else 'N/A'), styles['Normal'])],
                    [Paragraph('<b>Contact 2:</b>', styles['Normal']), Paragraph(safe_str(contacts[1] if len(contacts) > 1 else 'N/A'), styles['Normal'])],
                    [Paragraph('<b>Contact 3:</b>', styles['Normal']), Paragraph(safe_str(contacts[2] if len(contacts) > 2 else 'N/A'), styles['Normal'])],
                ]
                police_table = Table(police_rows, colWidths=col_w)
                police_table.setStyle(table_style_base)
                story.append(police_table)
                story.append(Spacer(1, 0.15 * inch))

            # Attachments - separate images and other files
            if attachments:
                story.append(Paragraph('Attachments', section_style))
                
                # Separate images from other attachments
                images = [att for att in attachments if att.get('type', '').startswith('image/')]
                other_files = [att for att in attachments if not att.get('type', '').startswith('image/')]
                
                # Display images first
                if images:
                    story.append(Paragraph('<b>Photos</b>', styles['Normal']))
                    # Create image grid (2 images per row, each max 3 inches wide)
                    images_per_row = 2
                    for img_idx in range(0, len(images), images_per_row):
                        row_images = images[img_idx:img_idx + images_per_row]
                        img_cells = []
                        
                        for img_att in row_images:
                            try:
                                # Extract base64 data from data URL
                                data_url = img_att.get('data', '')
                                if data_url.startswith('data:'):
                                    # Format: data:image/png;base64,<encoded_data>
                                    base64_data = data_url.split(',', 1)[1]
                                else:
                                    base64_data = data_url
                                
                                # Decode base64 to bytes
                                img_bytes = base64.b64decode(base64_data)
                                img_buffer = BytesIO(img_bytes)
                                
                                # Create image with max size 3 inches, preserve aspect ratio
                                img = Image(img_buffer, width=3*inch, height=3*inch, kind='proportional')
                                
                                # Create cell with image and filename
                                img_cell_content = [img, Spacer(1, 0.1*inch), Paragraph(safe_str(img_att.get('name')), styles['Normal'])]
                                img_cells.append(img_cell_content)
                            except Exception as e:
                                # Fallback to filename if image fails to decode
                                img_cells.append([Paragraph(f"Image: {safe_str(img_att.get('name'))}", styles['Normal'])])
                        
                        # Pad row with empty cell if odd number of images
                        if len(img_cells) < images_per_row:
                            img_cells.append([Paragraph('', styles['Normal'])])
                        
                        # Create table for this row with flexible widths
                        img_table = Table([img_cells], colWidths=[3.25*inch, 3.25*inch])
                        img_table.setStyle(TableStyle([
                            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                            ('VALIGN', (0, 0), (-1, -1), 'TOP'),
                            ('LEFTPADDING', (0, 0), (-1, -1), 6),
                            ('RIGHTPADDING', (0, 0), (-1, -1), 6),
                            ('TOPPADDING', (0, 0), (-1, -1), 6),
                            ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
                        ]))
                        story.append(img_table)
                        story.append(Spacer(1, 0.1*inch))
                
                # Display other file types as metadata table
                if other_files:
                    if images:
                        story.append(Spacer(1, 0.1*inch))
                    story.append(Paragraph('<b>Other Files</b>', styles['Normal']))
                    att_rows = [[Paragraph('<b>File Name</b>', styles['Normal']), Paragraph('<b>Type</b>', styles['Normal']), Paragraph('<b>Size</b>', styles['Normal'])]]
                    for att in other_files:
                        size_bytes = att.get('size', 0)
                        if size_bytes >= 1024 * 1024:
                            size_label = f"{size_bytes / 1024 / 1024:.2f} MB"
                        else:
                            size_label = f"{size_bytes / 1024:.2f} KB"
                        
                        att_type = att.get('type', 'unknown').split('/')[0].capitalize() if '/' in att.get('type', '') else 'File'
                        att_rows.append([
                            Paragraph(safe_str(att.get('name')), styles['Normal']),
                            Paragraph(att_type, styles['Normal']),
                            Paragraph(size_label, styles['Normal']),
                        ])
                    
                    att_table = Table(att_rows, colWidths=[2.0*inch, 1.5*inch, 1.0*inch])
                    att_table.setStyle(table_style_base)
                    story.append(att_table)

            # Build the PDF
            doc.build(story)
            pdf_buffer.seek(0)
            pdf_content = pdf_buffer.getvalue()

            # Send PDF response with proper headers
            self.send_response(HTTPStatus.OK)
            self.send_header('Content-Type', 'application/pdf')
            self.send_header('Content-Disposition', f'inline; filename="incident-report-{incident_id}.pdf"')
            self.send_header('Content-Length', str(len(pdf_content)))
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
            self.end_headers()
            self.wfile.write(pdf_content)
            print(f"PDF generated successfully for incident {incident_id}")
            
        except Exception as error:
            print(f"ERROR generating PDF for incident {incident_id}: {str(error)}", flush=True)
            import traceback
            traceback.print_exc()
            self.send_error(500, f'Error generating PDF: {str(error)}')

    def _load_users(self):
        with open(USERS_FILE, 'r', encoding='utf-8') as handle:
            users = json.load(handle)

        normalized_users, changed = normalize_user_records(users)
        if changed:
            self._save_users(normalized_users)

        return normalized_users

    def _save_users(self, users):
        atomic_write_json(USERS_FILE, users)

    def _extract_session_token(self):
        auth_header = self.headers.get('Authorization', '')
        if auth_header.startswith('Bearer '):
            return auth_header.removeprefix('Bearer ').strip()

        cookie_header = self.headers.get('Cookie', '')
        if cookie_header:
            cookie = SimpleCookie()
            cookie.load(cookie_header)
            morsel = cookie.get(SESSION_COOKIE_NAME)
            if morsel:
                return morsel.value

        return ''

    def _issue_session(self, user):
        session_id = secrets.token_urlsafe(32)
        expires_at = utc_now() + datetime.timedelta(seconds=SESSION_TTL_SECONDS)
        session_record = {
            'sessionId': session_id,
            'username': user['username'],
            'role': user.get('role', 'user'),
            'createdAt': utc_now().isoformat(),
            'expiresAt': expires_at.timestamp(),
        }
        with SESSION_LOCK:
            sessions = load_session_store()
            sessions[session_id] = session_record
            save_session_store(sessions)
        return build_session_token(session_id, expires_at.timestamp(), user['username'], user.get('role', 'user'))

    def _clear_session(self, token):
        parsed_token = normalize_session_token(token)
        if parsed_token is None:
            return

        with SESSION_LOCK:
            sessions = load_session_store()
            sessions.pop(parsed_token['sessionId'], None)
            save_session_store(sessions)

    def _get_session(self):
        token = self._extract_session_token()
        if not token:
            return None

        parsed_token = normalize_session_token(token)
        if parsed_token is None:
            return None

        with SESSION_LOCK:
            sessions = load_session_store()
            session = sessions.get(parsed_token['sessionId'])
            if not session:
                return None

            expected_signature = sign_session_id(
                parsed_token['sessionId'],
                parsed_token['expiresAt'],
                session.get('username', ''),
                session.get('role', 'user'),
            )
            if not hmac.compare_digest(parsed_token['signature'], expected_signature):
                return None

            if session.get('expiresAt', 0) < utc_now().timestamp():
                sessions.pop(parsed_token['sessionId'], None)
                save_session_store(sessions)
                return None

            return {
                'token': token,
                'sessionId': parsed_token['sessionId'],
                'username': session.get('username', ''),
                'role': session.get('role', 'user'),
                'expiresAt': session.get('expiresAt', 0),
                'createdAt': session.get('createdAt'),
            }

    def _require_session(self, allow_anonymous=False):
        session = self._get_session()
        if session is None and not allow_anonymous:
            self.send_json({'success': False, 'message': 'Authentication required.'}, status=401)
            return None

        return session

    def _require_dragon_superuser(self):
        session = self._require_session()
        if session is None:
            return None

        if session.get('username') != 'Dragon' or session.get('role') != 'superuser':
            self.send_json({'success': False, 'message': 'Only Super User Dragon can manage users.'}, status=403)
            return None

        return session

    def _build_session_cookie(self, token, expired=False):
        cookie = SimpleCookie()
        cookie[SESSION_COOKIE_NAME] = token
        morsel = cookie[SESSION_COOKIE_NAME]
        morsel['path'] = '/'
        morsel['httponly'] = True
        morsel['samesite'] = 'Lax'
        secure_request = self.headers.get('X-Forwarded-Proto', '').split(',')[0].strip() == 'https' or self.headers.get('Host', '').endswith('.app.github.dev')
        if secure_request:
            morsel['secure'] = True

        morsel['max-age'] = '0' if expired else str(SESSION_TTL_SECONDS)
        return cookie.output(header='').strip()

    def _read_json(self):
        content_length = int(self.headers.get('Content-Length', 0))
        if content_length <= 0:
            raise ValueError('No content')
        raw = self.rfile.read(content_length)
        return json.loads(raw.decode('utf-8'))

    def serve_static(self):
        if self.path.startswith('/'): 
            file_path = self.path.lstrip('/')
        else:
            file_path = self.path

        if file_path in {'', '.'}:
            file_path = 'index.html'

        if '..' in file_path:
            self.send_response(HTTPStatus.BAD_REQUEST)
            self.end_headers()
            return

        full_path = os.path.join(BASE_DIR, file_path)
        if os.path.isdir(full_path):
            full_path = os.path.join(full_path, 'index.html')

        if not os.path.exists(full_path):
            self.send_response(HTTPStatus.NOT_FOUND)
            self.end_headers()
            return

        extension = os.path.splitext(full_path)[1].lower()
        content_type = {
            '.html': 'text/html; charset=utf-8',
            '.css': 'text/css; charset=utf-8',
            '.js': 'application/javascript; charset=utf-8',
        }.get(extension, 'application/octet-stream')

        with open(full_path, 'rb') as handle:
            content = handle.read()

        self.send_response(HTTPStatus.OK)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def send_json(self, payload, status=200, extra_headers=None):
        body = json.dumps(payload).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        for header_name, header_value in (extra_headers or {}).items():
            self.send_header(header_name, header_value)
        self.end_headers()
        self.wfile.write(body)


if __name__ == '__main__':
    server = ThreadingHTTPServer(('0.0.0.0', 8000), Handler)
    print('Server running on http://0.0.0.0:8000')
    server.serve_forever()
