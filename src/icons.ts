const paths:Record<string,string>={
    folder:'M3 18V5a1 1 0 0 1 1-1h6l2 3h7a1 1 0 0 1 1 1v2M2 19l3-9h17l-3 9z',
    photo:'M3 4h18v16H3z M3 16l5-5 4 4 3-3 6 6 M16 8a1 1 0 1 0 0 .01',
    help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.5 2.6Q12 12.4 12 14m0 3h.01',
    zoomOut:'M5 12h14',zoomIn:'M5 12h14M12 5v14',down:'m6 9 6 6 6-6',
    fit:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M7 8h10v8H7z',
    check:'M5 12l4.5 4.5L19 7',
    grid:'M3 3h18v18H3zM9 3v18m6 0V3M3 9h18M3 15h18',
    ccw:'M3 11a9 9 0 1 1 2.5 7M3 5v6h6',cw:'M21 11a9 9 0 1 0-2.5 7M21 5v6h-6',
    horizontal:'M12 2v3m0 3v3m0 3v3m0 3v2 M8 5 2 19h6z M16 5l6 14h-6z',
    vertical:'M2 12h3m3 0h3m3 0h3m3 0h2 M5 8l14-6v6z M5 16l14 6v-6z',
    inspect:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v6m0 10v6M1 12h6m10 0h6',
    pin:'M8 3h8m-7 0v6l-4 5v1h14v-1l-4-5V3M12 15v7',
    copy:'M9 9h11v12H9zM15 6V3H4v12h2',
    sliders:'M3 6h4m4 0h10M3 18h10m4 0h4M7 3h4v6H7zM13 15h4v6h-4z',
    reset:'M3 10a9 9 0 1 1 1 7M3 4v6h6',
    cursor:'M4.5 1.5V21l5-5 3 6.75 3.75-1.75-3-6H18z',
    close:'M5 5l14 14M5 19 19 5',max:'M3 3h18v18H3z',min:'M2 13h20',
    restoreWindow:'M3 7h14v14H3z M7 7V3h14v14h-4',
    layers:'m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
    eye:'M2 12q10-16 20 0-10 16-20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    panel:'M3 4h18v16H3zM15 4v16'
}
export const icon=(id:string)=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[id]+'"/></svg>'
export function initIcons(){
    for(const e of document.querySelectorAll<HTMLElement>('[data-icon]')){
        e.insertAdjacentHTML('afterbegin',icon(e.dataset.icon!))
        if(e.title&&!e.textContent?.trim())e.setAttribute('aria-label',e.title)
    }
}
