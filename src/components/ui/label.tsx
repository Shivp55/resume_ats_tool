import * as React from 'react'
export function Label(props:{children:React.ReactNode, htmlFor?:string, className?:string}){
  return <label htmlFor={props.htmlFor} className={`block text-sm font-medium text-slate-700 ${props.className||''}`}>{props.children}</label>
}
