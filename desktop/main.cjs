'use strict'
const {app,BrowserWindow,ipcMain,session,dialog,clipboard,nativeImage}=require('electron')
const path=require('node:path')
const {fileURLToPath}=require('node:url')
const io=require('node:fs/promises')

const entry=path.join(__dirname,'PixelViewer.html')
const linux=process.platform==='linux'
const known=new Set()
let win
function trusted(event){
  if(!win||win.isDestroyed()||event.sender!==win.webContents)return false
  const frame=event.senderFrame
  if(!frame||frame!==win.webContents.mainFrame)return false
  // Chromium and Node can serialize the same Windows short path as ~ or %7E.
  try{
    const url=new URL(frame.url)
    return url.protocol==='file:'&&!url.host&&!url.search&&!url.hash&&fileURLToPath(url)===entry
  }catch{return false}
}
function local(file){
  return typeof file==='string'&&path.isAbsolute(file)&&!file.includes('\0')
}
function allowed(event,file){
  if(!trusted(event)||!known.has(file))throw Error('Please select this image again.')
}
function handle(channel,fn){
  ipcMain.handle(channel,(event,...args)=>{
    if(!trusted(event))throw Error('Unexpected caller.')
    return fn(...args)
  })
}
function selected(paths){
  if(!Array.isArray(paths)||!paths.every(local))
    throw Error('Select local images.')
  for(const file of paths)known.add(file)
  return paths
}
handle('pick',async()=>{
  const {filePaths}=await dialog.showOpenDialog(win,{
    properties:['openFile','multiSelections'],
    filters:[{name:'Images',extensions:['jpg','jpeg','png','bmp']},{name:'All files',extensions:['*']}]
  })
  return selected(filePaths)
})
handle('drop',selected)
handle('control',op=>{
  if(op==='close')win.close()
  if(op==='minimize')win.minimize()
  if(op==='maximize')win.isMaximized()?win.unmaximize():win.maximize()
})
handle('icon',data=>{
  if(!linux&&data.startsWith('data:image/png;base64,'))win.setIcon(nativeImage.createFromDataURL(data))
})
handle('text',text=>clipboard.writeText(text))
function metadata(stat){
  if(!stat.isFile()||stat.size>256*1024*1024)throw Error('Expected an image file up to 256 MiB.')
  return {size:stat.size,lastModified:stat.mtimeMs}
}
ipcMain.handle('image-stat',async(event,file)=>{
  allowed(event,file)
  return {...metadata(await io.stat(file)),name:path.basename(file)}
})
ipcMain.handle('image-read',async(event,file,stamp,size)=>{
  allowed(event,file)
  const fd=await io.open(file,'r')
  try{
    async function verify(){
      const stat=metadata(await fd.stat())
      if(stat.size!==size||stat.lastModified!==stamp)throw Error('Image is still being written.')
    }
    await verify()
    const bytes=await fd.readFile()
    await verify()
    return bytes
  }finally{await fd.close()}
})
function launch(){
  session.defaultSession.setPermissionCheckHandler(()=>false)
  session.defaultSession.setPermissionRequestHandler((_contents,_permission,answer)=>answer(false))
  session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},
    (_details,answer)=>answer({cancel:true}))
  win=new BrowserWindow({
    frame:false,icon:path.join(__dirname,'pixel-viewer.png'),title:'Pixel Viewer',
    width:1440,height:980,minWidth:600,minHeight:480,show:false,backgroundColor:'#181a1e',
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,
      nodeIntegration:false,webSecurity:true,webviewTag:false}
  })
  win.removeMenu()
  for(const name of ['maximize','unmaximize'])
    win.on(name,()=>win.webContents.send('maximized',win.isMaximized()))
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.once('ready-to-show',()=>{
    win.show()
    win.webContents.send('maximized',win.isMaximized())
  })
  win.loadFile(entry).catch(error=>{dialog.showErrorBox('Pixel Viewer',error.message);app.quit()})
}
if(!app.requestSingleInstanceLock())app.quit()
else{
  app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus()}})
  app.on('window-all-closed',()=>{app.quit()})
  app.whenReady().then(launch)
}
