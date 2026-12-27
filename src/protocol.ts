import type {ImagePlane} from './pixels'

export type Plane=ImagePlane & {format:string,bits:number,channels:number}
export type DecodeRequest={id:number,data:ArrayBuffer}
export type DecodeReply={id:number,plane:Plane}|{id:number,error:string}
