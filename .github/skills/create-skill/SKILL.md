---
name: create-skill
description: "Use when you need to turn a repeated workflow, debugging method, or review checklist into a reusable skill in this workspace."
---

# Create a Reusable Skill

Use this skill when a conversation reveals a repeatable multi-step workflow that should be preserved for future use.

## When to use
- A task follows a clear sequence of steps.
- The workflow includes decision points or branching logic.
- The process should be reusable by future chats or teammates.
- The task is better expressed as a skill than as a one-off answer.

## Workflow
1. Review the conversation and identify the workflow being followed.
2. Extract the core steps, decision points, and completion criteria.
3. Decide whether the result should be workspace-scoped or personal.
4. Draft a skill file with clear frontmatter and a useful structure:
   - purpose and when to use it
   - step-by-step instructions
   - decision points and branching
   - completion checks
   - example prompts
5. Save the skill in the appropriate location, typically .github/skills/<name>/SKILL.md for workspace-scoped skills.
6. Review the skill for clarity, specificity, and likely usefulness.
7. Ask for feedback on any ambiguous or weak parts before finalizing.

## Decision points
- If the workflow is broad and always relevant, consider an instruction instead of a skill.
- If the workflow is single-step with clear inputs, a prompt may be a better fit.
- If the workflow has multiple stages and should be reused often, a skill is the right choice.

## Completion checklist
- The skill has a clear name and description.
- The workflow is easy to follow in order.
- The skill explains when and when not to use it.
- The instructions are specific enough that another agent could follow them.
- The file is placed in the correct workspace-scoped location.

## Example prompts
- "Turn this debugging workflow into a reusable skill."
- "Create a skill for our review checklist."
- "Package this multi-step implementation pattern into a SKILL.md."
