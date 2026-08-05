import { contextBridge } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { Api } from 'shared-types'

// Custom APIs for renderer
const api: Partial<Api> = {
  printEnv() {
    console.log('Node Version: %s', process.versions.node)
    console.log('Electron Version: %s', process.versions.electron)
  }
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
