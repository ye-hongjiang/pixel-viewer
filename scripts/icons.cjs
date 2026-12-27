const sharp=require('sharp')

async function generate(){
  const {data,info}=await sharp('src/brand/favicon.svg').ensureAlpha().raw().toBuffer({resolveWithObject:true})
  for(const size of [16,20,24,26,32,40,48,64,128,256]){
    const pixels=Buffer.alloc(size*size*4)
    // Sample pixel centers. At an exact boundary prefer the upper/right cell.
    for(let y=0;y<size;y++){
      const row=Math.ceil((y+.5)*info.height/size)-1
      for(let x=0;x<size;x++){
        const col=Math.floor((x+.5)*info.width/size)
        const offset=(row*info.width+col)*4
        data.copy(pixels,(y*size+x)*4,offset,offset+4)
      }
    }
    await sharp(pixels,{raw:{width:size,height:size,channels:4}}).png().toFile('src/brand/mark-'+size+'.png')
  }
}

generate()
