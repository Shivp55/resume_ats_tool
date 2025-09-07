import * as React from 'react'
export function Input(props: React.InputHTMLAttributes<HTMLInputElement>){
  return <input className={`w-full rounded-lg border p-2 text-sm focus:outline-none focus:ring ${props.className||''}`} {...props}/>
}
