import { useId } from "react";

type Point = [number,number,number];
const project=([x,y,z]:Point)=>[370+(x-y)*3.1,146+(x+y)*1.4-z*3.2];
const points=(list:Point[])=>list.map(p=>project(p).join(",")).join(" ");
const footprint=(x:number,y:number,z:number,w:number,d:number):Point[]=>[[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z]];
function Block({x,y,z,w,d,h,glass=false,wood=false}:{
  x:number;y:number;z:number;w:number;d:number;h:number;glass?:boolean;wood?:boolean
}){
  const [a,b,c,d0]=footprint(x,y,z,w,d);
  const [e,f,g,h0]=footprint(x,y,z+h,w,d);
  return <g stroke="#4b4437" strokeWidth=".8" strokeLinejoin="round">
    <polygon points={points([d0,c,g,h0])} fill={glass?"#8191a0":wood?"#c7a565":"#e5dfd2"}/>
    <polygon points={points([c,b,f,g])} fill={glass?"#344453":wood?"#83602b":"#b4ac9e"}/>
    {(glass||wood) && <g stroke={wood?"#694817":"#1e2c39"} strokeWidth={wood?".7":"1.8"}>
      {Array.from({length:Math.floor(w/(wood?1.3:7))},(_,i)=><polyline key={i} points={points([[x+i*(wood?1.3:7),y+d,z],[x+i*(wood?1.3:7),y+d,z+h]])}/>)}
      {Array.from({length:Math.floor(d/(wood?1.3:7))},(_,i)=><polyline key={i} points={points([[x+w,y+i*(wood?1.3:7),z],[x+w,y+i*(wood?1.3:7),z+h]])}/>)}
      {glass && <polyline stroke="#dbe3eb" strokeWidth="1" points={points([[x,y+d,z+h-2],[x+w,y+d,z+h-2],[x+w,y,z+h-2]])} fill="none"/>}
    </g>}
    <polygon points={points([e,f,g,h0])} fill={glass?"#8799a8":"#fffdf7"}/>
    <polygon points={points([a,b,f,e])} fill="none" stroke="none"/>
  </g>;
}
function Tree({x,y,size}:{x:number;y:number;size:number}){
  const [cx,cy]=project([x,y,0]);
  return <g transform={`translate(${cx} ${cy}) scale(${size})`}>
    <ellipse rx="21" ry="6" fill="#302314" opacity=".13"/>
    <path d="M0 0V-45" stroke="#625139" strokeWidth="3"/>
    <g stroke="#7a623b" strokeWidth=".7">
      <ellipse cy="-49" rx="17" ry="37" fill="#d9ac53"/>
      <ellipse cy="-42" cx="5" rx="15" ry="29" fill="#bd9143"/>
      <ellipse cy="-38" cx="-7" rx="12" ry="25" fill="#ebcd90"/>
      <path d="M0 -6V-69M0 -22l10 -20M0 -28l-12 -21M0 -42l9 -17" fill="none"/>
    </g>
  </g>
}
export function StudioDrawing({variant=0}:{variant?:number}) {
  const id=useId().replace(/:/g,"");
  const levels=[2,1,4][variant]||2;
  return <svg className="studio-drawing" viewBox="0 0 760 500" aria-hidden>
    <defs><pattern id={id} width="62" height="28" patternUnits="userSpaceOnUse"><path d="M0 0L62 28M62 0L0 28" stroke="currentColor" opacity=".12" strokeWidth=".8"/></pattern></defs>
    <rect width="760" height="500" fill={`url(#${id})`}/>
    <g transform={levels===4?"translate(70 89) scale(.84)":"translate(0 4)"}>
      <g stroke="currentColor" fill="none" opacity=".38" strokeDasharray="5 5">
        {[0,18,92].map(i=><g key={i}><polyline points={points([[-18,i,0],[123,i,0]])}/><polyline points={points([[i,-19,0],[i,126,0]])}/></g>)}
        {[...footprint(0,0,0,100,86)].map(([x,y,z],i)=><polyline key={i} points={points([[x,y,z],[x,y,72]])}/>)}
      </g>
      <polygon points={points(footprint(4,0,-4,109,90))} fill="#543e18" opacity=".12"/>
      <Block x={0} y={0} z={-3} w={101} d={88} h={3}/>
      <polygon points={points(footprint(5,5,0,90,76))} fill="#d6c9a9"/>
      <Tree x={6} y={20} size={1.25}/><Tree x={9} y={33} size={.85}/>
      <Block x={14} y={10} z={0} w={72} d={56} h={2}/>
      {Array.from({length:levels},(_,i)=>{
        const z=i*21+2,offset=i%2?6:0;
        return <g key={i}>
          <Block x={18+offset} y={14} w={62} d={43} z={z} h={19} glass/>
          <Block x={13+offset} y={11} w={15} d={52} z={z} h={19}/>
          <Block x={30+offset} y={56} w={13} d={3} z={z} h={19} wood/>
          <Block x={79+offset} y={16} w={2} d={18} z={z} h={19} wood/>
          {[45,62,79].map(p=><Block key={p} x={p+offset} y={62} w={1} d={1} z={z} h={19}/>)}
          <Block x={10+offset} y={8} w={77} d={60} z={z+19} h={2}/>
        </g>
      })}
      <Block x={24} y={17} z={levels*21+2} w={39} d={22} h={2}/>
      <Block x={27} y={19} z={levels*21+4} w={33} d={18} h={.4} glass/>
      {Array.from({length:7},(_,i)=><polyline key={i} points={points([[27+i*5.5,19,levels*21+4.5],[27+i*5.5,37,levels*21+4.5]])} stroke="#bbc5cb"/>)}
      <Block x={45} y={70} z={0} w={43} d={10} h={.4} glass/>
      {[0,1,2,3,4].map(i=><Block key={i} x={29} y={66+i*4} z={0} w={10} d={3} h={1.5-i*.28}/>)}
      <Tree x={12} y={75} size={1.2}/><Tree x={21} y={77} size={.7}/><Tree x={95} y={22} size={1.4}/><Tree x={94} y={34} size={1.05}/>
      <g stroke="currentColor" strokeWidth="1" fill="none">{[0,88].map(v=><g key={v}><polyline points={points([[v,92,0],[v,101,0]])}/><polyline points={points([[v-1,97,0],[v+1,97,0]])}/></g>)}
        <polyline points={points([[0,97,0],[88,97,0]])}/>
      </g>
    </g>
  </svg>
}
