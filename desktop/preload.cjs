'use strict'
const {contextBridge,ipcRenderer,webUtils}=require('electron')
let drop,maximized
ipcRenderer.on('maximized',(_event,value)=>maximized?.(value))
window.addEventListener('dragover',event=>event.preventDefault(),true)
window.addEventListener('drop',async event=>{
  event.preventDefault()
  event.stopImmediatePropagation()
  if(!event.isTrusted||!drop)return
  const paths=Array.from(event.dataTransfer.files,file=>webUtils.getPathForFile(file))
  if(!paths.length||paths.some(file=>!file))return
  await ipcRenderer.invoke('drop',paths)
  drop(paths,event.clientX,event.clientY)
},true)
contextBridge.exposeInMainWorld('pixelDesktop',{
  windowControls:{
    minimize:()=>ipcRenderer.invoke('control','minimize'),
    toggleMaximize:()=>ipcRenderer.invoke('control','maximize'),
    close:()=>ipcRenderer.invoke('control','close'),
    onMaximized:fn=>{maximized=fn}
  },
  pick:()=>ipcRenderer.invoke('pick'),
  onDrop:fn=>{drop=fn},
  setIcon:data=>ipcRenderer.invoke('icon',data),
  copyText:text=>ipcRenderer.invoke('text',text),
  stat:path=>ipcRenderer.invoke('image-stat',path),
  read:(path,stamp,size)=>ipcRenderer.invoke('image-read',path,stamp,size),
})
