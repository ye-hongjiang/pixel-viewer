const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const fs=require('node:fs')
const sharp=require('sharp')
const {png,bmp}=require('./fixtures.cjs')
const pageFile=resolve(require('../scripts/web-path.cjs'))
const errors=[]
async function test(browser){
    const p=await browser.newPage({viewport:{width:1440,height:940},colorScheme:'dark'})
    p.setDefaultTimeout(6000)
    p.on('pageerror',e=>errors.push(e.message))
    p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
    await p.context().setOffline(true)
    await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.clip=t}}}))
    await p.goto(pathToFileURL(pageFile).href)
    await p.waitForFunction(()=>document.querySelector('#dims').textContent==='320 × 200')
    assert.equal(await p.isVisible('#titlebar'),false)
    assert.equal(await p.isVisible('header #appName'),true)
    const click=id=>p.click('#'+id),text=sel=>p.textContent(sel)
    const field=async(id,v)=>{await p.fill('#'+id,String(v));await p.press('#'+id,'Enter')}
    const hex=()=>text('#hex code')
    assert.equal(await p.getAttribute('#grid','aria-pressed'),'true')
    const load=async f=>{
        await p.setInputFiles('#file',f)
        await p.waitForFunction(n=>document.querySelector('.tab.selected span').textContent===n,f.name)
        assert.equal(await p.getAttribute('#grid','aria-pressed'),'true')
    }
    assert.equal(await p.locator('#export').count(),0)
    assert.doesNotMatch(await text('#dialog'),/export|save png|ctrl\s*\+\s*(o\s*\/\s*)?s\b/i)
    // Dispatch without invoking the browser's own Save Page dialog.
    for(const modifier of ['ctrlKey','metaKey']){
        const handled=await p.evaluate(modifier=>!window.dispatchEvent(new KeyboardEvent('keydown',{
            key:'s',[modifier]:true,cancelable:true
        })),modifier)
        assert.equal(handled,false)
    }
    // Compare the preview against the four corners of the original sample.
    const corners=()=>p.locator('#orientationPreview canvas').evaluate(canvas=>{
        const ctx=canvas.getContext('2d'),x=canvas.width-1,y=canvas.height-1
        return [[0,0],[x,0],[0,y],[x,y]].map(([i,j])=>[...ctx.getImageData(i,j,1,1).data])
    })
    const [a,b,c,d]=await corners()
    for(const [op,label,expected] of [
        ['cw','90° CW',[c,a,d,b]],['cw','180°',[d,c,b,a]],
        ['cw','90° CCW',[b,d,a,c]],['cw','Original',[a,b,c,d]],
        ['horizontal','Flipped horizontally',[b,a,d,c]],
        ['cw','90° CW · Flip V',[d,b,c,a]],
        ['cw','Flipped vertically',[c,d,a,b]],
        ['cw','90° CW · Flip H',[a,c,b,d]]
    ]){
        await click(op)
        assert.equal(await text('#orientationLabel'),label)
        assert.equal(await p.isDisabled('#restoreOrientation'),label==='Original')
        assert.deepEqual(await corners(),expected)
    }
    await click('restoreOrientation')
    assert.deepEqual(await corners(),[a,b,c,d])
    await field('x',247);await field('y',82)
    await field('zoom',2400)
    // Scan the centered 24px cell on the image, excluding the separate pin overlay.
    const cellColors=()=>p.locator('#image').evaluate(async canvas=>{
        await new Promise(requestAnimationFrame)
        const row=canvas.getContext('2d').getImageData(Math.floor(canvas.width/2)-12,Math.floor(canvas.height/2),24,1)
        return new Set(new Uint32Array(row.data.buffer)).size
    })
    assert((await cellColors())>1,'Expected a grid line at 24×')
    await click('grid')
    assert.equal(await cellColors(),1)
    await load(png('testing.png',3,2,[18,52,86,0,128,10,255,127,1,2,3,255]))
    const rect=await p.locator('#image').boundingBox()
    const cx=rect.x+rect.width/2,cy=rect.y+rect.height/2
    await p.mouse.click(cx-256,cy-128)
    assert.equal(await hex(),'#12345600')
    assert.equal(await text('#pin span'),'Pinned')
    await p.mouse.move(cx,cy)
    assert.equal(await hex(),'#12345600')
    await click('hex')
    assert.equal(await p.evaluate(()=>window.clip),'#12345600')
    await p.keyboard.press('Control+Shift+c')
    assert.equal(await p.evaluate(()=>window.clip),'18, 52, 86, 0')
    await click('float')
    assert.equal(await p.evaluate(()=>window.clip),'0.0706, 0.2039, 0.3373, 0.0000')
    await p.keyboard.press('ArrowRight')
    assert.equal(await hex(),'#800AFF7F')
    await p.selectOption('#transfer','encode')
    assert.equal(await hex(),'#BC38FF7F')
    await click('original')
    assert.equal(await hex(),'#800AFF7F')
    await click('result')
    await p.selectOption('#transfer','decode')
    assert.equal(await hex(),'#3701FF7F')
    await click('invert')
    assert.equal(await hex(),'#C8FE007F')
    await click('gray')
    assert.equal(await hex(),'#E0E0E07F')
    await click('reset')
    await p.keyboard.press('ArrowLeft')
    await click('cw')
    assert.equal(await text('#dims'),'2 × 3')
    assert.equal(await p.inputValue('#x'),'1')
    assert.equal(await p.inputValue('#y'),'0')
    await click('horizontal')
    assert.equal(await p.inputValue('#x'),'0')
    assert.equal(await hex(),'#12345600')
    await click('vertical')
    assert.equal(await p.inputValue('#y'),'2')
    await click('reset')
    assert.equal(await p.inputValue('#x'),'0')
    await p.getByRole('button',{name:'RGB',exact:true}).click()
    await click('grid')
    await field('zoom',12345)
    await p.waitForTimeout(100)
    const colors=await p.evaluate(()=>{
        const canvas=document.querySelector('#image')
        const data=canvas.getContext('2d').getImageData(0,Math.floor(canvas.height/2),canvas.width,1).data
        const unique=new Set()
        for(let i=0;i<data.length;i+=4)if(data[i+3])unique.add(data.slice(i,i+3).join(','))
        return [...unique]
    })
    assert.deepEqual(colors,['18,52,86','128,10,255','1,2,3'])
    await click('grid')
    await p.getByRole('button',{name:'A',exact:true}).click()
    await click('cw')
    await p.selectOption('#transfer','decode')
    assert.equal(await text('#dims'),'2 × 3')
    for(const [y,value] of ['#02091800','#3701FF7F','#000000FF'].entries()){
        await field('y',y)
        assert.equal(await hex(),value)
    }
    await click('original')
    assert.equal(await hex(),'#010203FF')
    await load(bmp())
    assert.equal(await text('#format'),'BMP')
    assert.equal(await hex(),'#010203FF')
    const jpg=await sharp({create:{width:3,height:1,channels:3,background:'#808080'}}).jpeg().toBuffer()
    await load({name:'gray.jpg',buffer:jpg,mimeType:'image/jpeg'})
    assert.equal(await hex(),'#808080FF')
    assert.deepEqual(await p.locator('#imageInfo dd').allTextContents(),['3 × 1','JPEG','RGBA8'])
    await p.click('#prevTab')
    assert.equal(await text('#imageInfo #format'),'BMP')
    await p.click('#nextTab')
    assert.equal(await text('#imageInfo #format'),'JPEG')
    await load(png('column.png',1,7,[12,34,56,78]))
    await field('y',6);await click('cw')
    assert.equal(await p.inputValue('#x'),'0')
    await click('ccw')
    assert.equal(await p.inputValue('#y'),'6')
    await p.setInputFiles('#file',png('too-wide.png',8193,1,[1,2,3,4]))
    await p.waitForFunction(()=>document.querySelector('#notice').textContent.includes('8192'))
    assert.equal(await text('.tab.selected span'),'column.png')
    await click('help');await click('restore')
    await p.waitForFunction(()=>!!document.querySelector('.tab.selected small'))
    await p.mouse.move(cx,cy)
    await p.mouse.wheel(0,-100)
    await p.waitForTimeout(180)
    await p.mouse.click(cx,cy)
    const before=await hex()
    await p.mouse.down();await p.mouse.move(cx-80,cy);await p.mouse.up()
    assert.equal(await hex(),before)
    assert.equal(await text('#pin span'),'Pinned')
    await p.keyboard.press('Escape')
    assert.equal(await text('#pin span'),'Live')
    await p.setViewportSize({width:390,height:844})
    await p.waitForSelector('aside',{state:'hidden'})
    await click('panel')
    assert(await p.isVisible('aside'))
    assert.deepEqual(errors,[])
    console.log('Offline browser tests OK')
}
async function hosted(browser){
    const server=require('node:http').createServer((_,res)=>{res.setHeader('Content-Type','text/html');res.end(fs.readFileSync(pageFile,'utf8').replace('const forceScalar=false','const forceScalar=true'))})
    server.listen(0,'127.0.0.1')
    await require('node:events').once(server,'listening')
    try{
        const page=await browser.newPage({deviceScaleFactor:1.5})
        await page.goto('http://127.0.0.1:'+server.address().port)
        await page.waitForFunction(()=>document.querySelector('#hex code').textContent==='#FFC9AFFF')
        await page.click('#actual')
        await page.waitForTimeout(150)
        assert.equal(await page.evaluate(()=>{
            const c=document.querySelector('#image'),data=c.getContext('2d').getImageData(0,c.height/2,c.width,1).data
            return new Uint32Array(data.buffer).filter(x=>x).length
        }),320)
        console.log('HTTP, scalar codec and high-DPI 1:1 OK')
    }finally{server.close()}
}
;(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
    try{await test(browser);await hosted(browser)}finally{await browser.close()}
})()
