// Fetched and run by the one-line install() stub. Replaces this Apps Script project's files with the repo's src/.
(function () {
  var REPO = (typeof CRUX_REPO !== 'undefined' && CRUX_REPO) || 'crux-operationsalert-art/crux-hiring-requisition-system';
  var base = 'https://raw.githubusercontent.com/' + REPO + '/main/src/';
  var list = JSON.parse(UrlFetchApp.fetch(base + 'manifest.json').getContentText());
  var files = list.map(function (f) { return { name: f.name, type: f.type, source: UrlFetchApp.fetch(base + f.file).getContentText() }; });
  var res = UrlFetchApp.fetch('https://script.googleapis.com/v1/projects/' + ScriptApp.getScriptId() + '/content', {
    method: 'put', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, payload: JSON.stringify({ files: files }) });
  if (res.getResponseCode() !== 200) throw new Error('Install failed (' + res.getResponseCode() + '): ' + res.getContentText().slice(0, 800));
  PropertiesService.getScriptProperties().setProperty('GITHUB_REPO', REPO);
  console.log('Installed ' + files.length + ' files from ' + REPO + '. Reload the editor, then run setup().');
})();
