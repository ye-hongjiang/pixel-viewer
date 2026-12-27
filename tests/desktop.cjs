const {resolve,dirname,join}=require('node:path')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const exe=resolve(process.argv[2])
const standalone=fs.existsSync(join(dirname(exe),'resources/app/main.cjs'))
const base=fs.mkdtempSync(resolve('.build/desktop-test-'))
const file=join(base,'测试图.png')
fs.writeFileSync(file,require('./fixtures.cjs').png('test',4,3,[1,128,13,0]).buffer)
;(async()=>{
    const app=standalone?await require('playwright')._electron.launch({
        executablePath:exe,args:['--user-data-dir='+base],chromiumSandbox:true,timeout:20000
    }):await require('./webview.cjs').launch(exe,base)
    try{
        const p=standalone?await app.firstWindow():app.p
        p.setDefaultTimeout(10000)
        await p.waitForFunction(()=>document.querySelector('#hex code')?.textContent==='#FFC9AFFF')
        assert.equal(await p.textContent('#version'),'v'+require('../desktop/package.json').version)
        assert.equal(await p.evaluate(()=>typeof require),'undefined')
        assert.equal(await p.evaluate(()=>typeof window.pixelDesktop),'object')
        assert.equal(await p.evaluate(()=>'exportPng' in window.pixelDesktop),false)
        assert.equal(await p.evaluate(()=>'copyPng' in window.pixelDesktop),false)
        assert.equal(await p.evaluate(name=>window.pixelDesktop.stat(name).then(()=>true,()=>false),file),false)
        assert.equal(await p.isVisible('#titlebar #appName'),true)
        assert.equal(await p.locator('header #appName').count(),0)
        assert.equal(await p.textContent('#windowTitle'),'sunset-ridge.png')
        assert.equal(await p.getAttribute('#min','aria-label'),'Minimize')
        assert.equal(await p.getAttribute('#close','aria-label'),'Close window')
        const max=p.locator('#max')
        const initial=await max.getAttribute('aria-label')
        const toggle=async label=>{
            await max.click()
            await p.waitForFunction(name=>document.querySelector('#max').getAttribute('aria-label')===name,label)
            assert.equal(await max.getAttribute('title'),label)
        }
        const initialIcon=await max.innerHTML()
        await toggle(initial==='Maximize'?'Restore':'Maximize')
        assert.notEqual(await max.innerHTML(),initialIcon)
        await toggle(initial)
        assert.equal(await max.innerHTML(),initialIcon)
        assert.deepEqual(await p.locator('#imageInfo dd').allTextContents(),['320 × 200','PNG','RGBA8'])
        assert.equal(await p.locator('footer').getByRole('button').count(),0)
        if(standalone){
            const second=resolve('assets/sunset-ridge.png')
            await app.evaluate(({dialog},files)=>{
                dialog.showOpenDialog=async(_,opts)=>{
                    if(!opts.properties.includes('multiSelections'))throw Error('Multi-select disabled')
                    return {filePaths:files}
                }
            },[file,second])
            await p.click('#open')
            await p.waitForFunction(()=>document.querySelector('#hex code').textContent==='#01800D00')
            await p.waitForFunction(()=>document.querySelectorAll('.tab').length===2)
            assert.equal(await p.textContent('#windowTitle'),'测试图.png')
            await p.click('#nextTab')
            assert.equal(await p.textContent('#windowTitle'),'sunset-ridge.png')
            assert.equal(await p.textContent('#dims'),'320 × 200')
            await p.click('#prevTab')
            assert.equal(await p.textContent('#windowTitle'),'测试图.png')
            assert.equal(await p.textContent('#hex code'),'#01800D00')
        }
        assert.equal(await p.getAttribute('#fit','aria-pressed'),'true')
        await p.click('#cw')
        assert.equal(await p.textContent('#dims'),standalone?'3 × 4':'200 × 320')
        await p.click('#background')
        await p.getByRole('menuitemradio',{name:'Black'}).click()
        assert.equal(await p.getAttribute('#background','value'),'black')
        assert.equal(await p.isVisible('#backgroundMenu'),false)
        assert.equal(await p.getAttribute('#grid','aria-pressed'),'true')
        await p.click('#grid')
        assert.equal(await p.getAttribute('#grid','aria-pressed'),'false')
        await p.click('#plus')
        assert.equal(await p.getAttribute('#fit','aria-pressed'),'false')
        await p.keyboard.press('Space')
        assert.equal(await p.getAttribute('#fit','aria-pressed'),'true')
        assert.equal(await p.getAttribute('#grid','aria-pressed'),'false')
        await p.selectOption('#transfer','encode')
        assert(await p.isVisible('#result'))
        assert.equal(await p.textContent('#orientationLabel'),'90° CW')
        await p.click('#restoreOrientation')
        assert.equal(await p.textContent('#orientationLabel'),'Original')
        assert.equal(await p.textContent('#dims'),standalone?'4 × 3':'320 × 200')
        assert.equal(await p.inputValue('#transfer'),'encode')
        if(process.argv.includes('--screenshots'))await screenshots(p)
        console.log('Desktop checks OK',standalone?'Electron':'WebView2')
    }finally{await app.close()}
})()

// Capture the desktop title bar and workspace at a consistent viewport size.
async function screenshots(p){
    const sharp=require('sharp')
    const session=await p.context().newCDPSession(p)
    await session.send('Emulation.setDeviceMetricsOverride',{width:1440,height:980,deviceScaleFactor:1,mobile:false})
    await p.emulateMedia({colorScheme:'dark'})
    const tabs=p.locator('.closeTab:visible')
    for(let n=await tabs.count();n>0;n--)await tabs.first().click()
    const sample=fs.readFileSync('assets/sunset-ridge.png')
    const files=[
        ['sunset-ridge.png',sample],
        ['luma.png',await sharp(sample).grayscale().png().toBuffer()],
        ['detail.png',await sharp(sample).extract({left:202,top:42,width:96,height:80}).png().toBuffer()]
    ]
    await p.setInputFiles('#file',files.map(([name,buffer])=>({name,buffer,mimeType:'image/png'})))
    await p.waitForFunction(()=>document.querySelectorAll('.tab').length===3)
    const field=async(id,value)=>{
        await p.fill('#'+id,String(value))
        await p.press('#'+id,'Enter')
    }
    const capture=async name=>{
        await p.mouse.move(2,2)
        await p.evaluate(async()=>{
            await document.fonts.ready
            await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
        })
        assert.equal(await p.textContent('#windowTitle'),'sunset-ridge.png')
        assert(await p.isVisible('#titlebar'))
        await p.screenshot({path:'docs/images/'+name+'.png'})
    }
    await field('x',109)
    await field('y',70)
    assert.equal(await p.textContent('#hex code'),'#FFC9AFFF')
    await capture('pixel-viewer')
    await p.locator('#titlebar').screenshot({path:'docs/images/titlebar.png'})
    await p.click('#cw')
    await p.click('#horizontal')
    await capture('orientation')
    await p.click('#restoreOrientation')
    await field('x',247)
    await field('y',82)
    await field('zoom',2400)
    await p.emulateMedia({colorScheme:'light'})
    assert.equal(await p.textContent('#hex code'),'#FFF3A2FF')
    assert.equal(await p.inputValue('#zoom'),'2400%')
    await capture('zoom')
}
