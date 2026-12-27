const assert=require('node:assert/strict')
const {ImageWorkspace}=require('../.build/test/workspace.js')
const {ImageImports}=require('../.build/test/imports.js')
const plane=(w=1,h=1)=>({w,h,format:'PNG',bits:8,channels:4,bytes:new Uint8Array(4*w*h)})

function admission(){
    const w=new ImageWorkspace(24),sample=plane()
    w.setSample('sample.png',sample)
    assert.throws(()=>w.add('large.png',plane(4,2)),/exceed 1 GiB/)
    assert.equal(w.current.image,sample)
    const full=w.add('full.png',plane(3,2))
    assert.equal(w.tabs.length,1)
    assert.throws(()=>w.loadSample(),/exceed 1 GiB/)
    assert.throws(()=>w.add('more.png',plane()),/exceed 1 GiB/)
    assert.equal(w.current,full)
    assert.equal(w.tabs.length,1)
    w.close()
    assert.equal(w.current.image,sample)
    assert(w.current.sample)
    w.close()
    assert.equal(w.tabs.length,1)
    w.add('small.png',plane())
    w.loadSample()
    w.loadSample()
    assert.equal(w.tabs.length,2)
    assert.equal(w.current.image,sample)
}

function images(){
    const w=new ImageWorkspace(),image=plane(3,2)
    image.bytes.set([18,52,86,0],8)
    const a=w.add('frame.png',image)
    a.inspect({x:2,y:0})
    a.locked=true
    a.adjust({...a.filter,invert:true})
    a.orient('cw')
    assert.deepEqual(a.point,{x:1,y:2})
    assert.deepEqual([...a.rgba()],[237,203,169,0])
    a.sourceRead=true
    assert(a.view.grid)
    a.view.grid=false
    const b=w.add('frame.png',plane()),c=w.add('frame.png',plane(),false)
    assert.deepEqual(w.tabs.map(t=>t.title),['frame.png','frame.png (2)','frame.png (3)'])
    assert.equal(w.current,b)
    assert(!b.locked&&!b.sourceRead&&b.view.grid&&!b.filter.invert)
    w.select(a)
    assert(a.locked&&a.sourceRead&&!a.view.grid)
    assert.deepEqual([...a.rgba()],[18,52,86,0])
    a.orient('horizontal')
    assert.deepEqual([...a.rgba()],[18,52,86,0])
    a.view.fitting=false
    assert.deepEqual(a.orientation,{turn:1,mirror:true})
    a.resetOrientation()
    assert.deepEqual(a.orientation,{turn:0,mirror:false})
    assert.deepEqual(a.point,{x:2,y:0})
    assert(a.filter.invert&&a.sourceRead&&a.locked&&!a.view.grid&&!a.view.fitting)
    a.orient('vertical')
    a.reset()
    assert.deepEqual(a.point,{x:2,y:0})
    assert.deepEqual([a.layout.width,a.layout.height],[3,2])
    assert(!a.filter.invert&&!a.sourceRead&&a.locked&&a.view.fitting)
    assert.deepEqual([...a.rgba()],[18,52,86,0])
    w.step(-1)
    assert.equal(w.current,c)
    w.step(1)
    assert.equal(w.current,a)
    w.select(b)
    w.close()
    assert.equal(w.current,c)
    w.close()
    assert.equal(w.current,a)
}

async function batches(){
    const w=new ImageWorkspace(),events=[]
    const imports=new ImageImports(w,async data=>{
        const id=new Uint8Array(data)[0]
        events.push('decode '+id)
        if(!id)throw Error('bad data')
        return plane()
    })
    const source=(name,id,size=1)=>({name,async getFile(){
        events.push('stat '+id)
        return {name,size,async arrayBuffer(){
            events.push('read '+id)
            return Uint8Array.of(id).buffer
        }}
    }})
    const one=imports.open([source('bad.png',0),source('a.png',1),source('b.png',2)])
    const two=imports.open([source('huge.png',3,256*1024**2+1)])
    const three=imports.open([source('c.png',4)])
    const first=await one
    assert.deepEqual([first.opened,first.failed],[2,1])
    assert.match(first.firstError,/bad\.png.*bad data/)
    assert.equal(w.current.name,'a.png')
    const failed=await two
    assert.deepEqual([failed.opened,failed.failed],[0,1])
    assert.match(failed.firstError,/huge\.png.*256 MiB/)
    assert.equal(w.current.name,'a.png')
    assert.equal((await three).opened,1)
    assert.equal(w.current.name,'c.png')
    assert.deepEqual(w.tabs.map(t=>t.name),['a.png','b.png','c.png'])
    assert.deepEqual(events,[
        'stat 0','read 0','decode 0','stat 1','read 1','decode 1',
        'stat 2','read 2','decode 2','stat 3','stat 4','read 4','decode 4'
    ])
}

async function interruptedBatch(){
    const w=new ImageWorkspace(12)
    const original=w.add('original',plane())
    const imports=new ImageImports(w,async buffer=>plane(buffer.byteLength))
    function source(name,size){
        return {name,async getFile(){return {name,size,async arrayBuffer(){return new ArrayBuffer(size)}}}}
    }
    const batch=[source('too big',3),source('first',1),source('second',1)]
    const result=await imports.open(batch,i=>{
        if(i===3){
            assert.equal(w.current.name,'first')
            w.select(original)
        }
    })
    assert.equal(result.failed,1)
    assert.equal(result.opened,2)
    assert.equal(w.current,original)
    assert.deepEqual(w.tabs.map(t=>t.name),['original','first','second'])
}

admission()
images()
Promise.all([batches(),interruptedBatch()]).then(()=>console.log('Tab budget, state, selection and serial imports OK'))
