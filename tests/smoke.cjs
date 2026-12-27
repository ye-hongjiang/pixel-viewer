// Node 24 can load the shared, dependency-free TypeScript directly.
const assert=require('node:assert/strict')
const {layout,position,offset,oriented,processor,neutral,identity,table}=require('../src/pixels.ts')
for(const w of [1,2,3,12,17])for(const h of [1,2,4,11,18]){
    const image={w,h,bytes:Uint8Array.from({length:4*w*h},(_,i)=>i%256)}
    let pose=identity()
    for(let turn=0;turn<4;turn++){
        for(const side of [pose,oriented(pose,'horizontal')]){
            const l=layout(image,side),seen=new Set()
            const write=processor(image,neutral()),pixel=new Uint8Array(4)
            for(let y=0;y<l.height;y++)for(let x=0;x<l.width;x++){
                const i=offset(l,{x,y})
                assert(i>=0&&i<w*h)
                seen.add(i)
                const p=position(l,i)
                assert(p.x===x&&p.y===y)
                write(i,pixel,0)
                assert.deepEqual(pixel,image.bytes.subarray(i*4,i*4+4))
                for(const [op,a,b] of [['cw',l.height-1-y,x],['ccw',y,l.width-1-x],['horizontal',l.width-1-x,y],['vertical',x,l.height-1-y]]){
                    const moved=position(layout(image,oriented(side,op)),i)
                    assert(moved.x===a&&moved.y===b)
                }
            }
            assert.equal(seen.size,w*h)
        }
        pose=oriented(pose,'cw')
    }
    assert.deepEqual(pose,identity())
}
for(const [transfer,expected] of [['none',[0,1,10,11,128,255]],['encode',[0,13,56,59,188,255]],['decode',[0,0,1,1,55,255]]]){
    const values=table({...neutral(),transfer})
    assert.deepEqual([0,1,10,11,128,255].map(i=>values[i]),expected)
    for(let i=1;i<256;i++)assert(values[i]>=values[i-1])
}
console.log('All 8 orientations, pixel mapping and transfer tests OK')
