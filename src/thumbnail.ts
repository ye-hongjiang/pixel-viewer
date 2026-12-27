import {identity,layout,offset} from './pixels'
import type {Plane} from './protocol'

// Tabs show the source. The orientation preview uses the same mapping as the viewport.
export function thumbnail(image:Plane,mapping=layout(image,identity())){
    const {width,height}=mapping
    const canvas=document.createElement('canvas')
    const scale=48/Math.max(width,height)
    const w=canvas.width=Math.max(1,Math.round(width*scale))
    const h=canvas.height=Math.max(1,Math.round(height*scale))
    const ctx=canvas.getContext('2d')!,frame=ctx.createImageData(w,h)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const k=4*offset(mapping,{x:Math.floor((x+.5)*width/w),y:Math.floor((y+.5)*height/h)})
        frame.data.set(image.bytes.subarray(k,k+4),4*(y*w+x))
    }
    ctx.putImageData(frame,0,0)
    return canvas
}
