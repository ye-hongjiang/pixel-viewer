// Embedded only in the native application. No native path comes from an HTML File.
async function runDesktop(start) {
    const edge = window.chrome?.webview
    const port = edge || window.webkit.messageHandlers.pixel
    const pending = new Map()
    let sequence = 0, drop, maximize
    function request(op, ...args) {
        return new Promise((resolve,reject) => {
            const id = ++sequence
            pending.set(id,{resolve,reject})
            port.postMessage(JSON.stringify([id,op,...args]))
        })
    }
    const pasteChunks = []
    window.pixelReply = ([id,value,error]) => {
        if (id === 'paste') {
            const [chunk,last] = value
            if (!chunk) {
                pasteChunks.length = 0
                document.getElementById('notice').textContent = 'Could not paste image. Use a PNG up to 256 MiB.'
                return
            }
            pasteChunks.push(Uint8Array.from(atob(chunk), c => c.charCodeAt(0)))
            if (last) { // Final chunk. Use the same import path as a local file.
                const data = new DataTransfer()
                data.items.add(new File(pasteChunks, 'Clipboard.png', {type: 'image/png'}))
                pasteChunks.length = 0
                const input = document.getElementById('file')
                input.files = data.files
                input.dispatchEvent(new Event('change'))
            }
            return
        }
        if (id === 'drop') return drop?.(...value)
        if (id === 'maximize') return maximize?.(value)
        if (id === 'closing') {
            window.dispatchEvent(new Event('beforeunload'))
            return request('closed')
        }
        const call = pending.get(id)
        pending.delete(id)
        if (error) call?.reject(new Error(error))
        else call?.resolve(value)
    }
    if (edge) edge.addEventListener('message', e => window.pixelReply(e.data))
    window.pixelDesktop = Object.freeze({
        windowControls: {
            minimize: () => request('minimize'),
            toggleMaximize: () => request('maximize'),
            close: () => request('close'),
            onMaximized: fn => { maximize = fn }
        },
        pick: () => request('pick'),
        onDrop: fn => { drop = fn },
        setIcon: png => { if (edge) request('icon',png.split(',')[1]) },
        stat: path => request('stat',path),
        async read(path,stamp,size) {
            const bytes = new Uint8Array(size)
            for (let offset=0; offset<size;) {
                const data = atob(await request('read',path,stamp,size,offset))
                if (!data.length) throw Error('Image is still being written.')
                for (let i=0; i<data.length; ++i) bytes[offset++] = data.charCodeAt(i)
            }
            return bytes
        },
        copyText: edge ? null : text => request('text',text)
    })
    start()
    request('ready')
}
