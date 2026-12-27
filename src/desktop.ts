import type {ImageSource} from './imports'
// Only the embedded desktop document supplies this bridge.
type DiskImage=Pick<File,'name'|'size'|'lastModified'|'arrayBuffer'>
interface Desktop {
    windowControls:{
        minimize():void
        toggleMaximize():void
        close():void
        onMaximized(notify:(maximized:boolean)=>void):void
    }
    pick():Promise<string[]>
    onDrop(fn:(paths:string[],x:number,y:number)=>void):void
    setIcon(png:string):void
    copyText:((text:string)=>Promise<void>)|null
    stat(path:string):Promise<Omit<DiskImage,'arrayBuffer'>>
    read(path:string,stamp:number,size:number):Promise<Uint8Array>
}
export const desktop=(window as Window & {pixelDesktop?:Desktop}).pixelDesktop

export function diskHandle(path:string):ImageSource{
    return {
        name:path.split(/[\\/]/).pop()||path,
        async getFile():Promise<DiskImage>{
            const stat=await desktop!.stat(path)
            return {...stat,async arrayBuffer(){
                const bytes=await desktop!.read(path,stat.lastModified,stat.size)
                return bytes.buffer as ArrayBuffer
            }}
        }
    }
}
