const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const assert=require('node:assert/strict')
const {png}=require('./fixtures.cjs')
const url=pathToFileURL(resolve(require('../scripts/web-path.cjs'))).href

async function check(browser){
    const page=await browser.newPage({viewport:{width:1280,height:800},colorScheme:'dark',reducedMotion:'reduce'})
    page.setDefaultTimeout(7000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.context().setOffline(true)
    await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.clip=text}}}))
    await page.goto(url)
    await page.waitForFunction(()=>document.querySelector('#hex code').textContent==='#FFC9AFFF')
    const settle=()=>page.evaluate(async()=>{
        await document.fonts.ready
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))
    })
    const focused=()=>page.evaluate(()=>document.activeElement.id)
    const pressed=id=>page.getAttribute('#'+id,'aria-pressed')
    const edit=async(id,value,key)=>{
        await page.fill('#'+id,value)
        await page.press('#'+id,key)
    }
    const panel=page.getByRole('button',{name:'Inspector',exact:true})
    const inspector=page.getByRole('complementary',{name:'Pixel inspector'})
    const centered=async()=>{
        await settle()
        const width=page.viewportSize().width
        const labels=await page.locator('#grid:visible,.backdrop span:visible').allInnerTexts()
        assert.deepEqual(labels.map(s=>s.trim()),['Grid','Background'])
        assert(await page.isVisible('.backdrop #tile'))
        assert(await page.isVisible('header .actions #help svg'),'Hidden Help icon at width '+width)
        assert(await page.isVisible('header .utilities #panel'))
        const [bar,files,utilities,open,help,...controls]=await page.evaluate(()=>[
            '.zoomTools','header .actions','header .utilities','#open','#help',
            '.zoomTools .group','#fit','#actual','#grid','.backdrop'
        ].map(s=>document.querySelector(s).getBoundingClientRect().toJSON()))
        assert(open.right<=help.left&&help.right<=utilities.left&&Math.abs(open.top-help.top)<1,
            'Help should sit beside Open at width '+width)
        const rows=Object.values(Object.groupBy(controls,r=>Math.round((r.top+r.bottom)/2)))
        if(width===390)assert.deepEqual(rows.map(row=>row.length),[3,2])
        for(const row of [[bar],...rows]){
            const first=row[0],last=row.at(-1)
            const offset=(first.left+last.right-width)/2
            assert(Math.abs(offset)<1,'Zoom controls offset by '+offset+'px at width '+width)
            assert(row.every((r,i)=>r.width>0&&r.left>=0&&r.right<=width&&(!i||row[i-1].right<=r.left)),
                'Clipped or overlapping zoom controls at width '+width)
            assert([files,utilities].every(r=>r.bottom<=first.top||r.top>=first.bottom||r.right<=first.left||r.left>=last.right),
                'Zoom controls overlap header actions at width '+width)
        }
    }
    await centered()
    assert.deepEqual(await inspector.locator('h2').allTextContents(),['Image Information','Pixel Inspector','Adjustments'])
    assert.deepEqual(await inspector.locator('#imageInfo dd').allTextContents(),['320 × 200','PNG','RGBA8'])
    assert.equal(await page.locator('footer #dims,footer #format').count(),0)
    const hint=page.locator('#hint')
    const keys=hint.locator('kbd')
    assert.deepEqual(await keys.allInnerTexts(),['Scroll','Drag','Click','Esc','↑↓←→'])
    assert(await keys.evaluateAll(items=>items.every(e=>getComputedStyle(e).borderTopStyle==='solid')))
    const checkHints=async pinned=>{
        assert.match(await hint.innerText(),/Click\s*Pin\s*Esc\s*Unpin/)
        const [pin,unpin]=await hint.locator('#pinHints span').evaluateAll(items=>items.map(e=>getComputedStyle(e).color))
        assert.notEqual(pin,unpin)
        assert.equal(pinned?unpin:pin,await page.locator('body').evaluate(e=>getComputedStyle(e).color))
    }
    await checkHints(false)
    await page.click('#image')
    await checkHints(true)
    await page.keyboard.press('Escape')
    await checkHints(false)
    const [fit,actual,grid]=await page.evaluate(()=>['fit','actual','grid'].map(id=>{
        const label=document.createTreeWalker(document.getElementById(id),NodeFilter.SHOW_TEXT).nextNode()
        const {fontFamily,fontSize,fontWeight}=getComputedStyle(label.parentElement)
        const text=document.createRange()
        text.selectNodeContents(label)
        return {fontFamily,fontSize,fontWeight,bottom:text.getBoundingClientRect().bottom}
    }))
    assert.deepEqual(actual,fit)
    assert.deepEqual(actual,grid)
    const background=page.locator('button#background'),menu=page.getByRole('menu')
    assert.equal(await background.getAttribute('aria-haspopup'),'menu')
    assert.equal(await background.getAttribute('value'),'checker')
    await panel.press('Enter')
    await inspector.waitFor({state:'hidden'})
    await centered()
    await panel.press('Enter')
    await inspector.waitFor()
    await centered()
    for(const id of ['zoom','x','y'])await page.press('#'+id,'Tab')
    assert.equal(await pressed('fit'),'true')
    assert.equal(await pressed('pin'),'false')
    await edit('zoom','125','Enter')
    await edit('zoom','300','Escape')
    assert.equal(await page.inputValue('#zoom'),'125%')
    await edit('x','247','Enter')
    await edit('y','82','Enter')
    await edit('x','0','Escape')
    assert.equal(await page.inputValue('#x'),'247')
    assert.equal(await page.textContent('#hex code'),'#FFF3A2FF')
    assert.equal(await pressed('pin'),'true')

    for(const [name,key] of [['Checkerboard','Enter'],['Black','Escape']]){
        await background.press('Enter')
        assert.equal(await background.getAttribute('aria-expanded'),'true')
        const current=menu.getByRole('menuitemradio',{name,checked:true})
        assert(await current.evaluate(item=>item===document.activeElement))
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press(key)
        assert.equal(await background.getAttribute('aria-expanded'),'false')
        assert.equal(await background.getAttribute('value'),'black')
        assert.equal(await focused(),'background')
        assert.deepEqual([await page.inputValue('#x'),await page.inputValue('#y')],['247','82'])
        assert.equal(await pressed('pin'),'true')
    }

    await page.press('#open','Tab')
    assert.equal(await focused(),'help')
    await page.getByRole('button',{name:/Help and shortcuts/}).press('Space')
    const dialog=page.getByRole('dialog',{name:/Pixel Viewer/})
    await dialog.waitFor()
    assert.equal(await focused(),'dismiss')
    const license=dialog.getByRole('button',{name:'Licenses'})
    for(const expanded of [true,false]){
        await license.press('Enter')
        assert.equal(await license.getAttribute('aria-expanded'),String(expanded))
        assert.equal(await page.isVisible('#licenseText'),expanded)
        if(expanded){
            const text=await page.textContent('#licenseText')
            assert(text.includes('GPL-3.0-only'))
            assert(text.includes(require('node:fs').readFileSync('LICENSE','utf8')))
            assert(text.includes('SIL OPEN FONT LICENSE'))
        }
    }
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    assert.equal(await focused(),'help')
    assert.equal(await pressed('pin'),'true')

    const snapshot=async()=>{
        await settle()
        return page.evaluate(()=>({
            color:getComputedStyle(document.body).color,
            hex:document.querySelector('#hex code').textContent,
            image:document.querySelector('#image').toDataURL()
        }))
    }
    const dark=await snapshot()
    await page.emulateMedia({colorScheme:'light'})
    const light=await snapshot()
    assert.notEqual(dark.color,light.color)
    assert.equal(dark.hex,light.hex)
    assert(dark.image===light.image,'Theme change altered the image canvas')

    const slider=page.locator('#exposure')
    const top=(await slider.boundingBox()).y
    await page.selectOption('#transfer','decode')
    assert.equal((await slider.boundingBox()).y,top)
    await page.click('#original')
    await page.emulateMedia({forcedColors:'active'})
    await page.focus('#grid')
    assert.equal(await pressed('grid'),'true')
    await page.keyboard.press('Space')
    assert.equal(await pressed('grid'),'false')
    assert.equal(await page.locator('#grid').evaluate(e=>getComputedStyle(e).outlineStyle),'dashed')
    assert.equal(await page.textContent('#hex code'),light.hex)
    await page.emulateMedia({forcedColors:'none'})

    const orientation=async label=>{
        assert.equal(await page.textContent('#orientationLabel'),label)
        assert.equal(await page.isDisabled('#restoreOrientation'),label==='Original')
    }
    await orientation('Original')
    await page.click('#result')
    const adjusted=await page.textContent('#hex code')
    assert.notEqual(adjusted,light.hex)
    for(const [operation,label] of [['cw','90° CW'],['horizontal','Flipped horizontally'],['vertical','Flipped vertically']]){
        await page.click('#'+operation)
        await orientation(label)
        await page.click('#restoreOrientation')
        await orientation('Original')
        assert.deepEqual([await page.inputValue('#x'),await page.inputValue('#y')],['247','82'])
        assert.equal(await page.textContent('#hex code'),adjusted)
        assert.equal(await page.inputValue('#zoom'),'125%')
        assert.equal(await pressed('pin'),'true')
    }
    await page.click('#cw')
    assert.equal(await page.textContent('#imageInfo #dims'),'200 × 320')
    await page.click('#reset')
    assert.equal(await page.textContent('#imageInfo #dims'),'320 × 200')
    await orientation('Original')
    assert.equal(await page.inputValue('#transfer'),'none')
    assert.equal(await page.textContent('#hex code'),light.hex)

    for(const width of [1249,1248,1105,1104,1041,960,897,896,833,800,768,737,736,657,656,640,480,390]){
        await page.setViewportSize({width,height:844})
        await centered()
        assert.equal(await hint.isVisible(),width>656)
        if(width>656){
            assert(await hint.getByText(width>736?'Navigate pixels':'1 px',{exact:true}).isVisible())
            const hints=await hint.boundingBox(),where=await page.locator('#where').boundingBox()
            assert(hints.x+hints.width<where.x&&where.x+where.width<=width,'Crowded footer at width '+width)
        }
    }
    await inspector.waitFor({state:'hidden'})
    await background.click()
    await settle()
    assert(await menu.evaluate(el=>{
        const r=el.getBoundingClientRect()
        return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight
    }),'Background menu extends outside the compact viewport')
    assert(await menu.getByRole('menuitemradio',{name:'Checkerboard'}).evaluate(item=>{
        const text=document.createRange()
        text.selectNodeContents(item.querySelector('span'))
        const check=item.querySelector('svg').getBoundingClientRect()
        return text.getClientRects().length===1&&check.left-text.getBoundingClientRect().right>=8
            &&item.getBoundingClientRect().right-check.right>=8
    }),'Checkerboard needs room before the checkmark and right edge')
    await menu.getByRole('menuitemradio',{name:'Checkerboard'}).click()
    assert.equal(await background.getAttribute('value'),'checker')
    assert.equal(await page.locator('footer button').count(),0)
    assert.equal(await page.locator('footer > :last-child').getAttribute('id'),'where')
    assert.equal(await page.innerText('#where code'),'X 247  Y 82')
    const cursor=await page.locator('#where svg').boundingBox()
    assert(cursor && cursor.width===cursor.height && cursor.width>0)
    await page.keyboard.press('Control+c')
    assert.equal(await page.evaluate(()=>window.clip),light.hex)
    await edit('zoom','12345.67','Enter')
    assert.equal(await page.inputValue('#zoom'),'12345.67%')
    assert(await page.locator('#zoom').evaluate(e=>e.scrollWidth<=e.clientWidth+1))
    await panel.press('Enter')
    await inspector.waitFor()
    await settle()
    assert(await page.isVisible('#imageInfo #format'))
    for(const selector of ['.viewbar','#image','#inspector']){
        assert(await page.locator(selector).evaluate(el=>{
            const r=el.getBoundingClientRect()
            return r.width>0&&r.height>0&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        }),selector+' is collapsed or obscured')
    }
    await page.click('#toAdjust')
    assert.equal(await focused(),'transfer')
    await page.click('#toPixels')
    assert.equal(await focused(),'pin')
    await panel.press('Enter')
    await inspector.waitFor({state:'hidden'})

    await page.setInputFiles('#file',png('fit.png',96,64,[64,128,192,255]))
    await page.getByRole('tab',{name:'fit.png'}).waitFor()
    assert.equal(await pressed('fit'),'true')
    await page.click('#grid')
    await page.press('#image','ArrowRight')
    const point=await page.textContent('#where code')
    const fitted=await snapshot()
    const restoreFit=async()=>{
        assert.equal(await pressed('fit'),'false')
        await page.keyboard.press('Space')
        assert.equal(await pressed('fit'),'true')
        assert((await snapshot()).image===fitted.image,'Space did not restore the original centered view')
        assert.equal(await pressed('pin'),'true')
        assert.equal(await page.textContent('#where code'),point)
        assert.equal(await pressed('grid'),'false')
    }
    await page.keyboard.press('p')
    assert.equal(await pressed('pin'),'false')
    await page.keyboard.press('p')
    assert.equal(await pressed('pin'),'true')
    await page.click('#plus')
    await restoreFit()
    await edit('zoom','225','Enter')
    const zoomed=await snapshot()
    await page.dragAndDrop('#image','#image',{targetPosition:{x:60,y:60}})
    assert((await snapshot()).image!==zoomed.image,'Dragging did not pan the image')
    await restoreFit()

    await page.setViewportSize({width:320,height:720})
    await centered()
    const cdp=await page.context().newCDPSession(page)
    await cdp.send('Page.setFontSizes',{fontSizes:{standard:32,fixed:26}})
    await panel.press('Enter')
    await inspector.waitFor()
    await settle()
    const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll(
        'header,.zoomTools,.viewbar,#channels,aside,section,#values,.sampleLine,.dataRow,footer'
    )].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.id||el.className||el.tagName))
    assert.deepEqual(overflow,[])
    assert.deepEqual(errors,[])
    console.log('Space to fit, centered zoom, background menu, orientation reset, keyboard editing, help dialog, themes and compact inspector OK')
}

;(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
    try{await check(browser)}finally{await browser.close()}
})()
