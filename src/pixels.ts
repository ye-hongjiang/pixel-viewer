export type ImagePlane = {w:number,h:number,bytes:Uint8Array}
export type Point = {x:number,y:number}
export type Filter = {transfer:'none'|'encode'|'decode', exposure:number, invert:boolean, gray:boolean}
export type Pose = {turn:number,mirror:boolean}
export const identity=():Pose=>({turn:0,mirror:false})
export const neutral=():Filter=>({transfer:'none',exposure:0,invert:false,gray:false})

// Reflections are applied along screen axes, after any previous rotation.
export function oriented(p:Pose,op:string):Pose {
    // Rotation and reflection do not commute. Pose stores the reflection last.
    const step=p.mirror?-1:1
    const turn=(p.turn+4+(op==='cw'?step:op==='ccw'?-step:op==='vertical'?2:0))%4
    return {turn,mirror:(op==='horizontal'||op==='vertical')!==p.mirror}
}
// Affine inverse, in units of source pixels. No resampling on quarter turns.
export function layout({w,h}:ImagePlane,{turn,mirror}:Pose){
    let [width,height,start,dx,dy]=[
        [w,h,0,1,w], [h,w,w*(h-1),-w,1],
        [w,h,w*h-1,-1,-w], [h,w,w-1,w,-1]
    ][turn]
    if(mirror){start+=dx*(width-1);dx=-dx}
    return {width,height,start,dx,dy}
}
export type Layout=ReturnType<typeof layout>
export function offset(l:Layout,p:Point){return l.start+p.x*l.dx+p.y*l.dy}
export function position(l:Layout,index:number):Point {
    const a=index-l.start
    // Each oriented scanline is contiguous in one source axis.
    if(l.width===1)return {x:0,y:a/l.dy}
    if(l.height===1)return {x:a/l.dx,y:0}
    if(Math.abs(l.dx)===1){
        const y=Math.round((a-l.dx*(l.width-1)/2)/l.dy)
        return {x:(a-y*l.dy)/l.dx,y}
    }
    const x=Math.round((a-l.dy*(l.height-1)/2)/l.dx)
    return {x,y:(a-x*l.dx)/l.dy}
}
export function transfer(v:number,mode:Filter['transfer']){
    if(mode==='encode')return v<=0.0031308?12.92*v:1.055*v**(1/2.4)-0.055
    if(mode==='decode')return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4
    return v
}
export function table(f:Filter){
    const factor=2**f.exposure
    return Uint8Array.from({length:256},(_,i)=>{
        const c=transfer(Math.min(1,i/255*factor),f.transfer)
        return Math.round((f.invert?1-c:c)*255)
    })
}
export function processor(source:ImagePlane,f:Filter){
    const lut=table(f),bytes=source.bytes
    // Shared by the inspector and viewport. Alpha bypasses the LUT.
    return (index:number,out:Uint8Array|Uint8ClampedArray,i:number)=>{
        const k=index*4
        let r=lut[bytes[k]],g=lut[bytes[k+1]],b=lut[bytes[k+2]]
        if(f.gray)r=g=b=Math.round(.2126*r+.7152*g+.0722*b)
        out[i]=r; out[i+1]=g; out[i+2]=b; out[i+3]=bytes[k+3]
    }
}
export function strings(bytes:ArrayLike<number>){
    const rgba=Array.from(bytes)
    return {
        hex:'#'+rgba.map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase(),
        decimal:rgba.join(', '),
        float:rgba.map(v=>(v/255).toFixed(4)).join(', ')
    }
}
