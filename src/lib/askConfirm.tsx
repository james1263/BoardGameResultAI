import { useState } from 'react'
import { createRoot } from 'react-dom/client'

// ?–ä»£ window.confirm / window.alert??
// Google App?LINE ç­‰å…§å»ºç€è¦½?¨å¸¸å¸¸ä??ƒé¡¯ç¤ºå??Ÿè?çª—ï??´æŽ¥?¶æ??Œå?æ¶ˆã€ï?ï¼?
// ?€ä»¥æ”¹?é??¢å…§?„ç¢ºèªè?çª—ã€‚ç”¨æ³•ï?if (!(await askConfirm('ç¢ºå??Žï?'))) return

type Options = { confirmText?: string; cancelText?: string; danger?: boolean }

function Dialog({
  message,
  confirmText,
  cancelText,
  danger,
  input,
  onDone,
}: {
  message: string
  confirmText: string
  cancelText: string | null
  danger: boolean
  input?: { placeholder: string; defaultValue?: string }
  onDone: (ok: boolean, text: string) => void
}) {
  const [text, setText] = useState(input?.defaultValue ?? '')
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      onClick={() => onDone(false, '')}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 3200,
        background: 'rgba(30, 40, 34, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div
        className="ac-box"
        onClick={(event) => event.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 340,
          background: '#fbf7ec',
          color: '#34463c',
          borderRadius: 16,
          padding: '20px 18px 16px',
          boxShadow: '0 10px 30px rgba(0,0,0,0.25)',
        }}
      >
        <p
          style={{
            margin: '0 0 16px',
            fontSize: 16,
            lineHeight: 1.6,
            whiteSpace: 'pre-line',
            overflowWrap: 'anywhere',
            maxHeight: '55vh',
            overflowY: 'auto',
          }}
        >
          {message}
        </p>
        {input && (
          <input
            className="ac-input"
            type="text"
            value={text}
            autoFocus
            placeholder={input.placeholder}
            onChange={(event) => setText(event.target.value)}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              margin: '0 0 16px',
              padding: '9px 12px',
              fontSize: 16,
              borderRadius: 10,
              border: '1px solid #b78a5a',
              background: '#fff',
              color: '#34463c',
            }}
          />
        )}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          {cancelText !== null && (
            <button
              type="button"
              className="ac-cancel"
              onClick={() => onDone(false, '')}
              style={{
                padding: '9px 16px',
                fontSize: 15,
                borderRadius: 999,
                border: '1px solid #b78a5a',
                background: '#fff',
                color: '#34463c',
              }}
            >
              {cancelText}
            </button>
          )}
          <button
            type="button"
            autoFocus={!input}
            onClick={() => onDone(true, text)}
            style={{
              padding: '9px 18px',
              fontSize: 15,
              borderRadius: 999,
              border: 'none',
              background: danger ? '#a8452f' : '#456b50',
              color: '#fff',
            }}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  )
}

function open(
  message: string,
  confirmText: string,
  cancelText: string | null,
  danger: boolean,
  input?: { placeholder: string; defaultValue?: string },
) {
  return new Promise<{ ok: boolean; text: string }>((resolve) => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    const finish = (ok: boolean, text: string) => {
      resolve({ ok, text })
      window.setTimeout(() => {
        root.unmount()
        host.remove()
      }, 0)
    }
    root.render(
      <Dialog
        message={message}
        confirmText={confirmText}
        cancelText={cancelText}
        danger={danger}
        input={input}
        onDone={finish}
      />,
    )
  })
}

export async function askConfirm(message: string, options: Options = {}): Promise<boolean> {
  const result = await open(
    message,
    options.confirmText ?? 'ç¢ºå?',
    options.cancelText ?? '?–æ?',
    options.danger ?? /?ªé™¤|?±è?|?¨æ?|ç§»é™¤|è¦†è?/.test(message),
  )
  return result.ok
}

export async function showNotice(message: string): Promise<void> {
  await open(message, 'å¥?, null, false)
}

// ?–ä»£ window.promptï¼šæ?è¼¸å…¥æ¡†ï??‰å?æ¶ˆå???nullï¼Œæ?ç¢ºå??žå‚³è¼¸å…¥?„æ?å­—ã€?
export async function askInput(
  message: string,
  options: {
    placeholder?: string
    defaultValue?: string
    confirmText?: string
    danger?: boolean
  } = {},
): Promise<string | null> {
  const result = await open(
    message,
    options.confirmText ?? 'ç¢ºå?',
    '?–æ?',
    options.danger ?? false,
    { placeholder: options.placeholder ?? '', defaultValue: options.defaultValue },
  )
  return result.ok ? result.text : null
}
