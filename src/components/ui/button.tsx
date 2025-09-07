import * as React from 'react'
type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & {variant?:'outline'|'default', size?:'sm'|'md'}
export function Button({className='', variant='default', size='md', ...rest}:Props){
  const base = 'inline-flex items-center justify-center rounded-xl px-4 py-2 text-sm shadow-sm transition active:translate-y-px'
  const styles = variant==='outline' ? 'border bg-white hover:bg-slate-50' : 'bg-slate-900 text-white hover:bg-slate-800'
  const sizes = size==='sm' ? 'px-3 py-1.5 text-xs' : ''
  return <button className={`${base} ${styles} ${sizes} ${className}`} {...rest} />
}
