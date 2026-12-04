function doGet(e) {
  return HtmlService.createTemplateFromFile('Index').evaluate().setTitle('Nuestro amigo secreto').addMetaTag('viewport','width=device-width, initial-scale=1');
}
function include_(filename) { return HtmlService.createHtmlOutputFromFile(filename).getContent(); }
function rpc(action,payload) { return App.rpc(action,payload); }
function setup_() { App.setup(); }
