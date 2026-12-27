import { useCallback, useEffect, useRef, useState } from 'react'
import { messageOf } from './format'

/** Load data for a screen: { data, error, reload, setData }. A late answer for an old request is dropped. */
export function useLoad(load, inputs) {
  const [state, setState] = useState({ data: null, error: '' })
  const call = useRef(0)
  const reload = useCallback(async () => {
    const mine = (call.current += 1)
    try {
      const { data } = await load()
      if (mine === call.current) setState({ data, error: '' })
    } catch (error) {
      if (mine === call.current) setState((old) => ({ ...old, error: messageOf(error, 'This did not load. Try again.') }))
    }
    // The caller lists what the request depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, inputs)
  useEffect(() => {
    reload()
    return () => { call.current += 1 }
  }, [reload])
  const setData = useCallback((change) => setState((old) => ({ ...old, data: change(old.data) })), [])
  return { ...state, reload, setData }
}
