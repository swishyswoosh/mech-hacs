import {commands} from './index.ts';
export const identityQueries = [
  {cid: 0, label: 'Main application version'},
  {cid: 1, label: 'Bootloader version'},
  {cid: 3, label: 'Board revision'},
  {cid: 6, label: 'Stored hardware address'},
  {cid: 19, label: 'Stats ID'},
  {cid: 23, label: 'Secondary application version'},
  {cid: 28, label: 'Secondary board revision'},
  {cid: 31, label: 'Processor name'},
  {cid: 36, label: 'Secondary bootloader version'},
].map(item => ({...item, available: true, command: () => commands.identity(item.cid)}));
export function readbackBytes(response:unknown){const data=(response as {data?:Uint8Array})?.data;if(!(data instanceof Uint8Array))throw new Error('Droid response bytes are unavailable.');return data.length?Array.from(data,byte=>byte.toString(16).padStart(2,'0')).join(' '):'Empty response payload';}
