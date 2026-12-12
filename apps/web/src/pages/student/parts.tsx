import { PROTO_ART } from '@/shared/assets/proto'
import { Icon, type IconName } from '@/shared/ui'

/** The bird mascot, optionally with a speech bubble of pictures instead of words. */
export function Mascot({
  say,
  size = 150,
  sad,
}: {
  say?: IconName[]
  size?: number
  sad?: boolean
}) {
  return (
    <div className="s-mascot" data-sad={sad || undefined}>
      <img src={PROTO_ART.mascot} alt="" width={size} height={size} />
      {say && (
        <div className="s-bubble" aria-hidden="true">
          {say.map((n) => (
            <Icon key={n} name={n} size={48} />
          ))}
        </div>
      )}
    </div>
  )
}
