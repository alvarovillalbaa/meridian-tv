// Fixed QR Model 2, version 6-L. The two permitted URLs are ASCII and fit in
// byte mode (134 bytes). Rows run top to bottom. The renderer adds the quiet zone.
const size=41
const ecb='https://data.ecb.europa.eu/data/datasets/EXR/EXR.D.USD.EUR.SP00.A'
const usgs='https://earthquake.usgs.gov/earthquakes/eventpage/'

function multiply(a:number,b:number) {
  let value=0
  while(b) {
    if(b&1) value^=a
    a=(a<<1)^((a&128)?0x11d:0)
    b>>=1
  }
  return value
}

// Each 68-byte block has 18 Reed–Solomon parity bytes.
function parity(data:number[]) {
  let generator=[1], root=1
  for(let i=0;i<18;i++) {
    generator=[...generator,0].map((n,j)=>j?n^multiply(generator[j-1],root):n)
    root=multiply(root,2)
  }
  const work=data.concat(Array(18).fill(0))
  for(let i=0;i<68;i++) {
    const factor=work[i]
    for(let j=0;j<=18;j++) work[i+j]^=multiply(factor,generator[j])
  }
  return work.slice(68)
}

function codewords(url:string) {
  const data=[0x40|(url.length>>4)]
  let carry=url.length&15
  for(const char of url) {
    const value=char.charCodeAt(0)
    data.push((carry<<4)|(value>>4))
    carry=value&15
  }
  data.push(carry<<4)
  for(let i=0;data.length<136;i++) data.push(i%2?0x11:0xec)
  const left=data.slice(0,68),right=data.slice(68)
  const second=right.concat(parity(right))
  return left.concat(parity(left)).flatMap((b,i)=>[b,second[i]])
}

function masked(mask:number,x:number,y:number) {
  const p=x*y
  return [(x+y)%2,y%2,x%3,(x+y)%3,((y>>1)+Math.floor(x/3))%2,
    p%2+p%3,(p%2+p%3)%2,((x+y)%2+p%3)%2][mask]===0
}

function matrix(bytes:number[],mask:number) {
  const cells=Array.from({length:size},()=>new Array<boolean>(size))
  for(let i=0;i<size;i++) cells[6][i]=cells[i][6]=i%2===0
  function square(cx:number,cy:number,radius:number) {
    for(let y=Math.max(0,cy-radius);y<=Math.min(size-1,cy+radius);y++)
      for(let x=Math.max(0,cx-radius);x<=Math.min(size-1,cx+radius);x++) {
        const d=Math.max(Math.abs(x-cx),Math.abs(y-cy))
        cells[y][x]=radius===4?d<2||d===3:d!==1
      }
  }
  square(3,3,4)
  square(size-4,3,4)
  square(3,size-4,4)
  square(34,34,2)

  // Two copies of the error-correction level and mask, with BCH check bits.
  const header=(8|mask)<<10
  let remainder=header
  for(let i=14;i>=10;i--) if(remainder&(1<<i)) remainder^=0x537<<(i-10)
  const format=(header|remainder)^0x5412
  for(let i=0;i<15;i++) {
    const bit=!!(format&(1<<i))
    if(i<8) {
      cells[i<6?i:i+1][8]=bit
      cells[8][size-1-i]=bit
    } else {
      cells[8][i===8?7:14-i]=bit
      cells[size-15+i][8]=bit
    }
  }
  cells[size-8][8]=true
  let pos=0, rising=true
  for(let right=size-1;right>0;right-=2) {
    if(right===6) right--
    for(let row=0;row<size;row++) {
      const y=rising?size-1-row:row
      for(const x of [right,right-1]) if(cells[y][x]===undefined) {
        const byte=bytes[pos>>3]??0 // seven zero remainder bits
        cells[y][x]=!!(byte&(128>>(pos%8)))!==masked(mask,x,y)
        pos++
      }
    }
    rising=!rising
  }
  return cells
}

// Avoid long runs, large solid regions, false finders and uneven contrast.
function penalty(rows:boolean[][]) {
  let score=0, black=0
  for(let y=0;y<size;y++) {
    for(let x=0;x<size;x++) {
      const v=rows[y][x]
      if(v) black++
      if(x&&y&&v===rows[y][x-1]&&v===rows[y-1][x]&&v===rows[y-1][x-1]) score+=3
    }
    for(const line of [rows[y],rows.map(r=>r[y])]) {
      let run=0, pattern=0
      for(let i=0;i<size;i++) {
        run=line[i]===line[i-1]?run+1:1
        score+=run===5?3:run>5?1:0
        pattern=((pattern<<1)|Number(line[i]))&0x7ff
        if(i>=10&&(pattern===0x05d||pattern===0x5d0)) score+=40
      }
    }
  }
  return score+10*Math.floor(Math.abs(black*20/(size*size)-10))
}

export function sourceQR(source:string,url:string):boolean[][]|undefined {
  if(typeof url!=='string') return
  const allowed=(source==='ecb'&&url===ecb)||
    (source==='usgs'&&url.startsWith(usgs)&&/^[A-Za-z0-9]{1,64}$/.test(url.slice(usgs.length)))
  if(!allowed) return
  const bytes=codewords(url)
  let best=matrix(bytes,0), cost=penalty(best)
  for(let mask=1;mask<8;mask++) {
    const candidate=matrix(bytes,mask), score=penalty(candidate)
    if(score<cost){best=candidate;cost=score}
  }
  return best
}
