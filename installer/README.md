# One-step install into a new Apps Script project
1. script.google.com/home/usersettings → turn **Google Apps Script API** ON.
2. New project → Project Settings → tick "Show appsscript.json" → set the manifest to:
   `{"timeZone":"Asia/Kolkata","runtimeVersion":"V8","oauthScopes":["https://www.googleapis.com/auth/script.projects","https://www.googleapis.com/auth/script.external_request"]}`
3. Replace Code.gs with (put your repo name):
   `var CRUX_REPO='crux-operationsalert-art/crux-hiring-requisition-system';function install(){eval(UrlFetchApp.fetch('https://raw.githubusercontent.com/'+CRUX_REPO+'/main/installer/bootstrap.js').getContentText())}`
4. Run `install` and allow. Reload the editor – all files appear. Then follow docs/SETUP_GUIDE.md from step 2 (run `setup`).
Later updates: run `updateFromGitHub` from the editor, then `setup`, then Deploy → Manage deployments → new version.
