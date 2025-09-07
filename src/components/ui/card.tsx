import * as React from 'react'
export function Card({className='', children}:{className?:string, children:React.ReactNode}){return <div className={`rounded-xl border bg-white ${className}`}>{children}</div>}
export function CardHeader({className='', children}:{className?:string, children:React.ReactNode}){return <div className={`p-4 border-b ${className}`}>{children}</div>}
export function CardContent({className='', children}:{className?:string, children:React.ReactNode}){return <div className={`p-4 ${className}`}>{children}</div>}
export function CardTitle({className='', children}:{className?:string, children:React.ReactNode}){return <div className={`font-semibold ${className}`}>{children}</div>}
