# Project workflow

Deploy completed and verified requested changes to the VPS when authorized by
the task. Commit or push to GitHub only when the owner explicitly requests it.
The owner authorized direct VPS deployment of completed, verified changes on
2026-12-03; an explicit local-only instruction for a task still takes precedence.
The owner replaced the earlier automatic GitHub push preference on 2026-12-03.

Keep credentials, environment files, production data, deployment backups, and
generated local verification artifacts out of commits. Report verification
failures or push failures accurately; do not force-push shared history.
