import { ALL_SHEET_TABS } from './googleSheetsStorage';

/**
 * Generates the hardened Google Apps Script Web App (`Code.gs`) deployed ONCE
 * under the SuperAdmin's Google account.
 *
 * Security, Concurrency & Paste-Safety Guarantees:
 * - Verifies `BRIDGE_SECRET` inside BOTH `doGet` and `doPost` before touching any spreadsheet.
 * - Uses `LockService.getScriptLock().tryLock(10000)` to serialize concurrent tab writes cleanly.
 * - Auto-creates 1 yearly Google Sheet per property named `<Property Name> DD.MM.YYYY` with all 13 tabs.
 * - Emits a single-line, comment-free JavaScript bundle (zero newlines and zero block comments)
 *   so pasting into Google Apps Script's Monaco editor on Android/iOS Chrome or Desktop
 *   NEVER triggers auto-indent staircasing or stray comment-close syntax errors.
 */
export const buildHardenedAppsScriptTemplate = (bridgeSecret: string): string => {
  const safeSecret = (bridgeSecret || 'REPLACE_WITH_VENUQ_BRIDGE_SECRET').replace(/['"\\\r\n]/g, '');
  const tabListLiteral = JSON.stringify(ALL_SHEET_TABS);

  const lines = [
    `var BRIDGE_SECRET='${safeSecret}';`,
    `var VENUQ_TABS=${tabListLiteral};`,
    `function jsonResponse(payload){return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);}`,
    `function verifySecret(incomingSecret){if(!BRIDGE_SECRET||BRIDGE_SECRET==='REPLACE_WITH_VENUQ_BRIDGE_SECRET'){return false;}return typeof incomingSecret==='string'&&incomingSecret===BRIDGE_SECRET;}`,
    `function ensureAllTabs(ss){var existingNames={};var sheets=ss.getSheets();for(var i=0;i<sheets.length;i++){existingNames[sheets[i].getName()]=true;}for(var t=0;t<VENUQ_TABS.length;t++){var tabName=VENUQ_TABS[t];if(!existingNames[tabName]){var created=ss.insertSheet(tabName);created.setFrozenRows(1);}}var defaultSheet=ss.getSheetByName('Sheet1');if(defaultSheet&&ss.getSheets().length>VENUQ_TABS.length){try{ss.deleteSheet(defaultSheet);}catch(e){}}}`,
    `function doGet(e){var secret=(e&&e.parameter&&e.parameter.secret)?e.parameter.secret:'';if(!verifySecret(secret)){return jsonResponse({ok:false,error:'Unauthorized: Invalid bridge secret.'});}return jsonResponse({ok:true,version:'2.0.0',timestamp:new Date().toISOString()});}`,
    `function doPost(e){var body;try{body=JSON.parse((e&&e.postData&&e.postData.contents)?e.postData.contents:'{}');}catch(err){return jsonResponse({ok:false,error:'Invalid JSON request payload.'});}if(!verifySecret(body.secret)){return jsonResponse({ok:false,error:'Unauthorized: Invalid bridge secret.'});}var action=body.action||'';if(action==='ping'){return jsonResponse({ok:true,version:'2.0.0',timestamp:new Date().toISOString()});}if(action==='ensureYearlySheet'){var title=String(body.title||'').trim();if(!title){return jsonResponse({ok:false,error:'Missing yearly sheet title.'});}var lock=LockService.getScriptLock();if(!lock.tryLock(10000)){return jsonResponse({ok:false,error:'Bridge busy (lock timeout). Retry shortly.'});}try{var ss=SpreadsheetApp.create(title);ensureAllTabs(ss);if(body.initialTabs&&typeof body.initialTabs==='object'){writeTabsInternal(ss,body.initialTabs);}return jsonResponse({ok:true,created:true,spreadsheetId:ss.getId(),spreadsheetUrl:ss.getUrl(),title:ss.getName(),serverTimestamp:new Date().toISOString()});}catch(err){return jsonResponse({ok:false,error:'Failed to create yearly sheet: '+err.message});}finally{lock.releaseLock();}}if(action==='readTabs'){var readId=String(body.spreadsheetId||'').trim();if(!readId){return jsonResponse({ok:false,error:'Missing spreadsheetId.'});}try{var readSs=SpreadsheetApp.openById(readId);var tabsOut={};var discovered=[];for(var i=0;i<VENUQ_TABS.length;i++){var name=VENUQ_TABS[i];var sh=readSs.getSheetByName(name);if(sh){discovered.push(name);var lastRow=sh.getLastRow();var lastCol=sh.getLastColumn();if(lastRow>0&&lastCol>0){tabsOut[name]=sh.getRange(1,1,lastRow,lastCol).getDisplayValues();}else{tabsOut[name]=[];}}}return jsonResponse({ok:true,spreadsheetTitle:readSs.getName(),discoveredTabs:discovered,tabs:tabsOut,serverTimestamp:new Date().toISOString()});}catch(err){return jsonResponse({ok:false,error:'Failed to read sheet: '+err.message});}}if(action==='writeTabs'){var writeId=String(body.spreadsheetId||'').trim();var tabsMap=body.tabs;if(!writeId||!tabsMap||typeof tabsMap!=='object'){return jsonResponse({ok:false,error:'Missing spreadsheetId or tabs payload.'});}var writeLock=LockService.getScriptLock();if(!writeLock.tryLock(10000)){return jsonResponse({ok:false,error:'Bridge busy (lock timeout). Retry shortly.'});}try{var writeSs=SpreadsheetApp.openById(writeId);ensureAllTabs(writeSs);var written=writeTabsInternal(writeSs,tabsMap);return jsonResponse({ok:true,updatedTabs:written,serverTimestamp:new Date().toISOString()});}catch(err){return jsonResponse({ok:false,error:'Failed to write tabs: '+err.message});}finally{writeLock.releaseLock();}}return jsonResponse({ok:false,error:'Unknown action: '+action});}`,
    `function writeTabsInternal(ss,tabsMap){var updated=[];var keys=Object.keys(tabsMap);for(var i=0;i<keys.length;i++){var tabName=keys[i];if(VENUQ_TABS.indexOf(tabName)===-1)continue;var rows=tabsMap[tabName];if(!Array.isArray(rows))continue;var sheet=ss.getSheetByName(tabName)||ss.insertSheet(tabName);sheet.clearContents();if(rows.length>0&&Array.isArray(rows[0])&&rows[0].length>0){var maxCols=0;for(var r=0;r<rows.length;r++){if(rows[r].length>maxCols)maxCols=rows[r].length;}var normalized=[];for(var r2=0;r2<rows.length;r2++){var rowCopy=rows[r2].slice();while(rowCopy.length<maxCols)rowCopy.push('');normalized.push(rowCopy);}sheet.getRange(1,1,normalized.length,maxCols).setValues(normalized);sheet.setFrozenRows(1);}updated.push(tabName);}return updated;}`,
  ];

  return lines.join(' ');
};
