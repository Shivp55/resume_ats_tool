import * as React from 'react'
type Props={checked:boolean,onCheckedChange:(v:boolean)=>void,id?:string}
export function Switch({checked,onCheckedChange,id}:Props){
  return (
    <button id={id} onClick={()=>onCheckedChange(!checked)} className={`h-6 w-10 rounded-full transition ${checked?'bg-slate-900':'bg-slate-300'} relative`}>
      <span className={`absolute top-0.5 transition ${checked?'left-5':'left-0.5'} inline-block h-5 w-5 rounded-full bg-white`} />
    </button>
  )
}
