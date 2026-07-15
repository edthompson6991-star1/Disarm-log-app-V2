---
name: implement-web-app-feature
description: "Use when adding or changing a feature in this camera disarm log app across the frontend, styling, and server layers."
---

# Implement a Feature in the Disarm Log App

Use this skill when a request requires a multi-step change in this project.

## When to use
- A feature affects the incident report form, user management, admin tools, or reporting workflow.
- The change spans more than one file.
- The behavior needs both UI updates and underlying logic.

## Workflow
1. Read the request carefully and identify the user-visible outcome.
2. Inspect the relevant implementation files:
   - app.js for frontend state, event handlers, and persistence
   - index.html for form layout and UI structure
   - styles.css for presentation and layout
   - server.py for authentication, account, or API behavior
3. Determine whether the change affects data flow, display, validation, or permissions.
4. Make the smallest change that satisfies the request while preserving existing behavior.
5. Update all affected layers together so the UI, logic, and server behavior stay consistent.
6. Verify the result by checking that the app still loads and the changed workflow behaves correctly.
7. Summarize the change and note any follow-up work if needed.

## Decision points
- If the change is mostly visual, start in index.html and styles.css, then update app.js only if interaction is required.
- If the change involves stored data or local state, inspect the persistence logic in app.js first.
- If the change affects account access or server-side validation, update server.py and ensure the frontend calls remain compatible.

## Completion checklist
- The requested behavior is implemented.
- Related UI, styles, scripts, and server logic remain consistent.
- Existing flows still work without regressions.
- The change is verified through direct review or a local run of the app.

## Example prompts
- "Add a new field to the incident report form."
- "Update the admin tools to support a new permission."
- "Add a new export option for the disarm log."
