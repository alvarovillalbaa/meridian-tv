import type { View } from '../../../packages/navigation'
import type { Story, Series } from '../../../packages/domain'
import type { Place } from '../../../packages/atlas'
import type { Settings } from '../../../packages/webos'

export interface Context {
  view():View
  prefs():Settings
  live():boolean
  clock():number
  fresh(source:string):boolean
  events():Story[]
  instruments():Series[]
  fmt(value?:string|null):string
  open(page:string,changes?:Partial<View>):void
  back():void
  render():void
  notice(text:string):void
  visit(place:Place):void
  fly(lon:number,lat:number):void
  readStory(event:Story):void
  showSeries(id:string):void
  save():void
}
