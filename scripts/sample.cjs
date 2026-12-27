// A deterministic, palette-based fixture. Deliberately sharp steps and 1 px features.
const sharp=require('sharp')
const w=320,h=200, pixels=Buffer.alloc(w*h*3)
let seed=231
const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const int=(n)=>Math.floor(n*rnd())
function dot(x,y,c){
  x=Math.round(x);y=Math.round(y)
  if(x<0||y<0||x>=w||y>=h)return
  pixels.writeUIntBE(parseInt(c,16),3*(y*w+x),3)
}
function box(x,y,a,b,c){for(let i=0;i<a;i++)for(let j=0;j<b;j++)dot(x+i,y+j,c)}
function line(x,y,u,v,c){
  const n=Math.max(1,Math.abs(u-x),Math.abs(v-y))
  for(let i=0;i<=n;i++)dot(x+(u-x)*i/n,y+(v-y)*i/n,c)
}
function ramp(y,stops){
  const i=stops.findIndex(s=>s[0]>=y)
  if(i<=0)return stops[i===0?0:stops.length-1][1]
  const [a,l]=stops[i-1],[b,r]=stops[i]
  return [0,2,4].map(k=>Math.round((parseInt(l.slice(k,k+2),16)*(b-y)+parseInt(r.slice(k,k+2),16)*(y-a))/(b-a)).toString(16).padStart(2,'0')).join('')
}
const sky=[[0,'453d96'],[26,'9861c2'],[50,'ed829e'],[72,'ffae77'],[98,'ffe49a'],[117,'fff0bc']]
for(let y=0;y<125;y++)box(0,y,w,1,ramp(y-y%3,sky))
for(let i=0;i<84;i++){
  let x=int(w),y=int(45)
  dot(x,y,'ffddcd')
  if(i%14===0){line(x-1,y,x+1,y,'ffc7cf');line(x,y-1,x,y+1,'fff9dd')}
}
let sx=185,sy=75
for(let j=-26;j<=26;j++){
  let m=Math.round(Math.sqrt(26.3**2-j*j))
  box(sx-m,sy+j,m*2+1,1,ramp(j,[[ -26,'fffceb'],[0,'fff5b7'],[26,'ffd78a']]))
}
function cloud(x,y,n,t,c,f){
  for(let i=0;i<32;i++){
    const u=int(n),a=int(15)+3,b=Math.round(t*(1-u/n)*rnd())
    box(x+u,y-b,a,b+1,c);if(rnd()<0.48)box(x+u,y+1+int(3),a,1,f)
  }
  box(x+int(20),y+1,n-12,1,f)
}
cloud(-9,32,79,18,'9950a4','fc92ae');cloud(78,46,43,8,'f790a6','ffb29c')
cloud(244,27,100,19,'9351a4','f883ae');cloud(207,53,74,7,'f98598','ffb98d')
cloud(127,69,36,3,'ffb976','ffd591');cloud(177,86,74,4,'ffac73','ffcc7f')
for(let i=0;i<22;i++)box(int(w),56+int(41),int(19)+2,1,'ffd295')
function path(x,points){
  for(let i=2;i<points.length;i+=2){
    if(points[i]>=x)return points[i-1]+(x-points[i-2])*(points[i+1]-points[i-1])/(points[i]-points[i-2])
  }
  return points.at(-1)
}
function ridge(points,shade,light,snow){
  let noise=0
  for(let x=0;x<w;x++){
    noise=.79*noise+1.9*(rnd()-.5)
    let y=Math.round(path(x,points)+noise),face=path(x+1,points)>path(x,points)
    for(let j=y;j<124;j++){
      const dx=j-y,u=x-dx*.72
      let c=ramp(j,shade)
      if(light){
        const striation=Math.sin(u*.76)+.7*Math.cos(u*.31)+.45*Math.cos(u*.17)
        if(dx<(face?12:1)+striation*5+int(3))c=light
        if(snow&&j<78&&dx<(face?7:1)+striation*3+int(2))c=snow
      }
      dot(x,j,c)
    }
  }
}
ridge([0,80,100,78,133,91,144,84,175,104,187,99,200,103,227,82,241,90,264,66,320,74],[[75,'d16488'],[108,'ffad80']],'ffbf83')
ridge([0,70,39,53,55,67,63,61,76,70,94,49,103,59,108,58,126,82,137,79,165,102,180,109,205,101,234,95,272,64,320,50],[[48,'563784'],[85,'97509c'],[119,'f6868b']],'ed7d9c','ffc9af')
ridge([0,62,24,74,33,71,68,96,78,88,94,98,100,96,119,108,148,112,174,118,208,109,219,101,242,92,255,85,273,89,320,66],[[60,'392c72'],[106,'69479c'],[124,'9d62b2']])
const water=[[124,'ffba8b'],[131,'ed899d'],[149,'a35fb1'],[173,'61449e'],[200,'252665']]
for(let y=124;y<h;y++){
  const d=y-124
  box(0,y,w,1,ramp(y-y%2,water))
  for(let i=0;i<43;i++){
    let x=int(w),len=int(8+.15*d)+1
    box(x,y,len,1,ramp(y-7+int(17),water))
  }
  for(let i=0;i<10;i++){
    let x=sx+(rnd()-.5)*(44+d*.7)
    box(x,y,int(9)+1,1,Math.abs(x-sx)<(24-d*.32)?'ffe59d':(d<40?'ffac81':'ec88a9'))
  }
}
function pine(x,y,s,c,shadow=c){
  box(x,y-s,Math.max(1,Math.floor(s/23)),s,c)
  for(let j=2;j<s*.87;j++){
    let k=Math.floor((j*.195+.4)*(.5+.6*(j%6)/6)*(.78+rnd()*.36))
    for(let a=-k;a<=k;a++)if(rnd()>.095)dot(x+a,y-s+j+Math.floor(.5*Math.abs(a))+int(2),a>0?shadow:c)
  }
}
function bank(points,c,tree,edge){
  for(let x=points[0];x<points.at(-2);x++){
    const top=Math.round(path(x,points)),base=Math.round(path(x,edge))
    line(x,top,x,base,c)
    if(int(3)===0)pine(x,top+1,Math.floor((base-top+4)*rnd()*.55)+3,c)
    if(int(4)===0)box(x,base+1+int(5),int(9)+2,1,c)
  }
}
bank([0,83,47,99,57,107,89,115,110,124,142,127],'453780',1,[0,138,142,127])
bank([184,128,213,118,251,109,320,83],'553882',1,[184,128,320,140])
bank([0,104,26,112,48,125,75,129,93,137],'29285f',1,[0,149,93,137])
bank([201,146,227,135,243,118,269,113,302,98,320,93],'252151',1,[201,146,320,171])
// Fire lookout, deck, supporting frame and antenna.
const ink='201b44',warm='a34d66',rim='ff986b'
for(let j=0;j<2;j++){
  let y=92+13*j
  line(245-j,y,262+j,y+13,ink);line(262+j,y,245-j,y+13,ink);box(245-j,y,18+2*j,2,ink)
}
for(const x of [245,260])for(let i=0;i<3;i++)line(x+i,92,x+i+(x===245?-3:3),119,ink)
box(237,90,34,3,ink);box(237,90,31,1,warm)
for(let x=237;x<271;x+=4)box(x,86,1,4,ink)
box(237,86,34,1,ink);box(242,77,24,13,ink);box(242,78,12,11,warm)
for(let i=0;i<5;i++)box(243+i*4,79,3,6,['ffca76','fff3a2','ffe382','ffa34a','fa7956'][i])
box(243,85,11,1,rim)
for(let i=0;i<9;i++)box(238+Math.floor(i*1.55),77-i,32-3*i,1,ink)
line(239,76,251,68,rim);line(251,68,256,68,ink)
box(256,50,1,19,ink);box(253,55,7,1,ink);box(254,59,5,1,ink);dot(256,49,'ffdf83')
for(let i=0;i<4;i++)line(266+i*2,95+i*6,268+i*2,101+i*6,ink)
for(let x=270;x<320;x++)dot(x,87+Math.sin((x-270)/50*3.14159)*7-(x-270)*.23,ink)
for(const [x,y,s] of [[227,136,30],[232,133,20],[276,119,44],[293,115,60],[310,115,47],[56,138,34],[21,135,56]])pine(x,y,s,ink)
for(const [x,y] of [[131,53],[139,58],[150,52],[146,60]]){line(x-3,y-1,x,y+1,ink);line(x,y+1,x+2,y-1,ink)}
const dark='11132f'
for(let x=0;x<w;x++){
  const y=Math.round(path(x,[0,135,32,149,48,161,79,164,110,188,147,194,164,202,192,202,218,189,260,180,271,157,320,134]))-int(4)
  box(x,y,1,h-y,dark)
  if(int(3)===0)line(x,y,x+int(5)-2,y-int(7),'2a214f')
  for(let i=0;i<3;i++)if(int(4)===0)box(x,y+int(14),int(4),1,['74365f','502961','bc506d'][i])
}
for(const [x,y,s] of [[4,165,125],[25,167,94],[47,176,60],[67,174,33],[86,196,57],[104,190,38],[125,199,20],[314,166,138],[304,164,97],[286,178,57],[262,190,43],[242,196,24]])pine(x,y,s,dark,'19153a')
sharp(pixels,{raw:{width:w,height:h,channels:3}}).png().toFile('assets/sunset-ridge.png')
