const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const assert=require('node:assert/strict')
const {png}=require('./fixtures.cjs')
const url=pathToFileURL(resolve(require('../scripts/web-path.cjs'))).href
const first=png('frame.png',64,32,[18,52,86,0])
const second=png('frame.png',13,17,[128,10,255,127])
const broken={name:'broken.png',mimeType:'image/png',buffer:Buffer.from('not a PNG')}
async function check(browser){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    page.setDefaultTimeout(7000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.context().setOffline(true)
    await page.goto(url)
    const tabs=page.getByRole('tab')
    const selected=()=>page.locator('.tab.selected span').textContent()
    const switchTo=i=>tabs.nth(i).click()
    const click=id=>page.click('#'+id)
    const fit=()=>page.getAttribute('#fit','aria-pressed')
    const grid=()=>page.getAttribute('#grid','aria-pressed')
    const hex=()=>page.textContent('#hex code')
    const count=n=>page.waitForFunction(n=>document.querySelectorAll('[role=tab]').length===n,n)
    const snapshot=async()=>{
        await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
        return page.evaluate(()=>({
            image:document.querySelector('#image').toDataURL(),
            marker:document.querySelector('#overlay').toDataURL(),
            controls:[...document.querySelectorAll('input,select,#background')].map(e=>[e.id,e.value,e.checked]),
            pressed:[...document.querySelectorAll('[aria-pressed=true]')].map(e=>e.id||e.textContent),
            readout:document.querySelector('#values').textContent
        }))
    }
    await count(1)
    const chooser=page.waitForEvent('filechooser')
    await click('open')
    const picker=await chooser
    assert(picker.isMultiple())
    await picker.setFiles([first,broken,second])
    await count(2)
    assert.deepEqual(await tabs.allTextContents(),['frame.png','frame.png (2)'])
    assert.match(await page.textContent('#notice'),/broken.png/)
    assert.equal(await selected(),'frame.png')
    assert.equal(await hex(),'#12345600')
    assert.equal(await fit(),'true')
    await click('pin')
    await click('cw')
    assert.equal(await grid(),'true')
    await click('grid')
    assert.equal(await grid(),'false')
    await click('background')
    await page.getByRole('menuitemradio',{name:'White'}).click()
    assert.equal(await page.getAttribute('#background','value'),'white')
    await page.selectOption('#transfer','encode')
    await click('invert')
    await click('original')
    await page.getByRole('button',{name:'RGB',exact:true}).click()
    await page.fill('#zoom','1875');await page.press('#zoom','Enter')
    await page.mouse.move(400,350)
    await page.mouse.down();await page.mouse.move(438,387);await page.mouse.up()
    assert.equal(await page.textContent('#orientationLabel'),'90° CW')
    const before=await snapshot()
    await switchTo(1)
    assert.equal(await fit(),'true')
    assert.equal(await grid(),'true')
    assert.equal(await hex(),'#800AFF7F')
    assert.equal(await page.textContent('#orientationLabel'),'Original')
    assert(await page.isDisabled('#restoreOrientation'))
    assert.equal(await page.textContent('#dims'),'13 × 17')
    assert.equal(await page.inputValue('#transfer'),'none')
    assert.equal(await page.getAttribute('#background','value'),'checker')
    assert.equal(await page.textContent('#pin span'),'Live')
    await click('gray')
    await switchTo(0)
    assert.equal(await fit(),'false')
    assert.equal(await grid(),'false')
    assert.deepEqual(await snapshot(),before)
    assert.equal(await page.textContent('#orientationLabel'),'90° CW')
    assert(await page.isEnabled('#restoreOrientation'))
    assert.equal(await page.textContent('#dims'),'32 × 64')
    assert.equal(await hex(),'#12345600')
    await click('result')
    assert.equal(await hex(),'#B4826200')
    await switchTo(1)
    assert(await page.isChecked('#gray'))
    await page.keyboard.press('[')
    assert.equal(await selected(),'frame.png')
    await page.keyboard.press(']')
    assert.equal(await selected(),'frame.png (2)')
    await page.locator('.tab .closeTab').first().click()
    assert.equal(await selected(),'frame.png (2)')
    await tabs.first().click({button:'middle'})
    await page.waitForSelector('.tab.selected small')
    const dispatch=(event,files)=>page.evaluate(({event,files})=>{
        const dt=new DataTransfer()
        for(const [name,b64] of files)dt.items.add(new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],name,{type:'image/png'}))
        window.dispatchEvent(event==='drop'?new DragEvent(event,{dataTransfer:dt}):new ClipboardEvent(event,{clipboardData:dt}))
    },{event,files:files.map(f=>[f.name,f.buffer.toString('base64')])})
    await dispatch('drop',Array.from({length:12},(_,i)=>({...first,name:'render-target-'+i+'.png'})))
    await dispatch('paste',[broken,second])
    await count(13)
    assert.equal(await fit(),'true')
    assert.equal(await grid(),'true')
    assert.equal(await selected(),'frame.png')
    assert.match(await page.textContent('#notice'),/broken.png/)
    await dispatch('drop',[{...broken,name:'unreadable.png'},broken])
    await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('unreadable.png'))
    assert.equal(await tabs.count(),13)
    assert.equal(await selected(),'frame.png')
    assert.equal(await hex(),'#800AFF7F')
    await page.setViewportSize({width:390,height:844})
    await click('nextTab')
    assert.equal(await selected(),'render-target-0.png')
    await click('prevTab')
    assert.equal(await selected(),'frame.png')
    // WebKitGTK reports Shift+Tab as Unidentified but keeps its physical key code.
    await page.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keydown',{
        key:'Unidentified',code:'Tab',ctrlKey:true,shiftKey:true,cancelable:true
    })))
    assert.equal(await selected(),'render-target-11.png')
    await click('nextTab')
    assert.equal(await selected(),'frame.png')
    await tabs.last().focus()
    await page.keyboard.press('Delete')
    await count(12)
    assert.equal(await selected(),'render-target-11.png')
    await page.keyboard.press('Home')
    assert.equal(await selected(),'render-target-0.png')
    await page.locator('.selected .closeTab').click()
    assert.equal(await selected(),'render-target-1.png')
    await tabs.first().focus()
    await page.keyboard.press(']')
    assert.equal(await selected(),'render-target-2.png')
    await page.keyboard.press('Delete')
    await count(10)
    assert.equal(await selected(),'render-target-3.png')
    assert.deepEqual((await tabs.allTextContents()).slice(0,2),['render-target-1.png','render-target-3.png'])
    assert.equal(await tabs.nth(1).evaluate(tab=>tab===document.activeElement),true)
    assert.deepEqual(errors,[])
    console.log('Multi-open, failed file, duplicate names, view restoration, adjusted RGBA, tab closing, drop, paste and overflow OK')
}
async function retrySample(browser){
    const page=await browser.newPage()
    page.setDefaultTimeout(7000)
    await page.addInitScript(()=>{
        const RealWorker=window.Worker
        window.Worker=class {
            constructor(){
                window.Worker=RealWorker
                throw Error('Initial worker unavailable')
            }
        }
    })
    for(const retry of ['restore','close']){
        await page.goto(url)
        await page.getByText('Initial worker unavailable').waitFor()
        if(retry==='restore'){
            await page.click('#help')
            await page.click('#restore')
        }else{
            await page.setInputFiles('#file',first)
            await page.click('.closeTab')
        }
        await page.waitForSelector('.tab.selected small')
        assert.equal(await page.textContent('#hex code'),'#FFC9AFFF')
    }
    await page.close()
    console.log('Sample recovery after a failed worker start OK')
}
;(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
    try{await check(browser);await retrySample(browser)}finally{await browser.close()}
})()
