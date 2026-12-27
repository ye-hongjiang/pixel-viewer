const {test}=require('node:test')
const assert=require('node:assert/strict')
const {ImageCodec}=require('../src/codec.ts')

let worker
class TestWorker {
    constructor(){ worker=this; this.sent=[] }
    postMessage(request,transfer){
        this.sent.push(structuredClone(request,{transfer}))
    }
    respond(index,reply){
        this.onmessage({data:{id:this.sent[index].id,...reply}})
    }
    terminate(){ this.terminated=true }
}

test('Concurrent decodes, transfer ownership, failure isolation and restart',{timeout:3000},async()=>{
    global.Worker=TestWorker
    const codec=new ImageCodec('')
    const plane={w:1,h:1,bytes:Uint8Array.of(11,22,33,0),bits:8,channels:4,format:'PNG'}
    const other={...plane,bytes:Uint8Array.of(90,80,70,255),format:'BMP'}
    const input=new ArrayBuffer(10)
    const first=codec.decode(input)
    const second=codec.decode(new ArrayBuffer(6))
    assert.equal(input.byteLength,0)
    assert.deepEqual(worker.sent.map(r=>r.data.byteLength),[10,6])
    worker.respond(1,{plane:other})
    worker.respond(0,{plane})
    assert.deepEqual(await first,plane)
    assert.deepEqual(await second,other)

    const previous=worker
    const broken=codec.decode(new ArrayBuffer(4))
    const pending=codec.decode(new ArrayBuffer(4))
    worker.respond(2,{error:'Invalid image'})
    await assert.rejects(broken,/Invalid image/)
    assert.equal(worker,previous)
    worker.respond(3,{plane})
    assert.deepEqual(await pending,plane)

    // Sending an already transferred buffer must leave other requests intact.
    const running=codec.decode(new ArrayBuffer(4))
    await assert.rejects(codec.decode(input),{name:'DataCloneError'})
    worker.respond(4,{plane})
    assert.deepEqual(await running,plane)

    for(const event of ['onerror','onmessageerror']){
        const failed=worker
        const a=codec.decode(new ArrayBuffer(4))
        const b=codec.decode(new ArrayBuffer(4))
        failed[event]()
        const errors=await Promise.allSettled([a,b])
        assert(errors.every(r=>r.status==='rejected'&&/worker failed/i.test(r.reason.message)))
        assert(failed.terminated)
        const retry=codec.decode(new ArrayBuffer(4))
        assert.notEqual(worker,failed)
        failed[event]() // A late error must not reject the replacement worker's requests.
        worker.respond(0,{plane})
        assert.deepEqual(await retry,plane)
    }
})
