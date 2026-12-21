import { Link, type LinkProps } from 'react-router-dom'

import { useBack } from './useBack'

export function BackLink({
  to,
  state,
  ...props
}: Omit<LinkProps, 'to' | 'onClick'> & { to: string }) {
  const back = useBack()
  return (
    <Link
      {...props}
      to={to}
      state={state}
      viewTransition
      replace
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
          return
        event.preventDefault()
        back(to, state)
      }}
    />
  )
}
