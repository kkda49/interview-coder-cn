import { useState } from 'react'
import { Check, Pencil, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { activeProfile, changeProfile, profilesFor, type ApiTarget } from '@/lib/api-profiles'
import { useSettingsStore } from '@/lib/store/settings'
import { cn } from '@/lib/utils'

export function ApiProfileSwitcher({
  target,
  onSwitch
}: {
  target: ApiTarget
  onSwitch: () => void
}) {
  const profiles = useSettingsStore((state) => state.apiProfiles)
  const list = profilesFor(profiles, target)
  const current = activeProfile(profiles, target)
  const [editor, setEditor] = useState<'add' | 'rename' | 'delete' | null>(null)
  const [draft, setDraft] = useState('')
  const name = draft.trim()
  const duplicate = list.some((p) => p.name === name) && !(editor === 'rename' && name === current)
  const deleting = editor === 'delete'
  const label = { screenshot: '截图模型', chat: '文字对话模型', transcription: '语音转录' }[target]

  return (
    <div
      role="group"
      aria-label={label + ' API 配置'}
      className="mb-4 flex flex-wrap items-center gap-2"
    >
      <span className="mr-1 text-sm font-medium">API 配置</span>
      {list.map((profile) => (
        <Button
          key={profile.name}
          variant="outline"
          size="sm"
          aria-pressed={profile.name === current}
          className={cn(
            'max-w-full shadow-none',
            profile.name === current &&
              'border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100 hover:text-blue-700'
          )}
          onClick={() => {
            if (profile.name === current) return
            onSwitch()
            changeProfile(target, { type: 'select', name: profile.name })
          }}
        >
          {profile.name === current && <Check className="size-3.5" />}
          <span className="truncate">{profile.name}</span>
        </Button>
      ))}
      <Button
        variant="outline"
        size="sm"
        className="border-dashed bg-transparent shadow-none"
        onClick={() => {
          setDraft('')
          setEditor('add')
        }}
      >
        <Plus className="size-3.5" />
        新增
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-8 text-neutral-500"
        aria-label="管理当前配置"
        data-tooltip="管理当前配置"
        onClick={() => {
          setDraft(current)
          setEditor('rename')
        }}
      >
        <Pencil className="size-3.5" />
      </Button>
      <Dialog open={editor !== null} onOpenChange={(open) => !open && setEditor(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {deleting ? '删除配置' : editor === 'add' ? '新增 API 配置' : '管理当前配置'}
            </DialogTitle>
            <DialogDescription>
              {deleting
                ? `确定删除「${current}」及其密钥？将切换到「${list.find((p) => p.saved)?.name}」。`
                : editor === 'add'
                  ? `创建后会切换到新配置，在下方填写${label}的地址、密钥和模型即可。原配置会保留。`
                  : `${label}的改动会自动保存到当前配置。`}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (!editor || (!deleting && (!name || duplicate))) return
              onSwitch()
              changeProfile(target, deleting ? { type: 'delete' } : { type: editor, name })
              setEditor(null)
            }}
          >
            {!deleting && (
              <div>
                <Input
                  aria-label="配置名称"
                  placeholder="配置名称，例如 工作、备用"
                  maxLength={24}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                />
                {duplicate && (
                  <p role="alert" className="mt-1 text-xs text-red-600">
                    已存在同名配置
                  </p>
                )}
              </div>
            )}
            <DialogFooter>
              {editor === 'rename' && list.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  className="mr-auto text-red-600"
                  onClick={() => setEditor('delete')}
                >
                  删除
                </Button>
              )}
              <Button type="button" variant="outline" onClick={() => setEditor(null)}>
                取消
              </Button>
              <Button
                type="submit"
                variant={deleting ? 'destructive' : 'default'}
                disabled={!deleting && (!name || duplicate)}
              >
                {deleting ? '确认删除' : editor === 'add' ? '创建并切换' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
