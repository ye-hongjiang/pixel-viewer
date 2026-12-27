import {readFileSync,writeFileSync} from 'node:fs'
import {Data,NtExecutable,NtExecutableResource,Resource} from 'resedit'

const path=process.argv[2]
const exe=NtExecutable.from(readFileSync(path))
const resources=NtExecutableResource.from(exe)
const groups=Resource.IconGroupEntry.fromEntries(resources.entries)
if(groups.length!==1)throw new Error('Expected a single Electron application icon group')
const {id,lang}=groups[0]
const icons=Data.IconFile.from(readFileSync(0)).icons.map(item=>item.data)
Resource.IconGroupEntry.replaceIconsForResource(resources.entries,id,lang,icons)
resources.outputResource(exe)
writeFileSync(path,Buffer.from(exe.generate()))
