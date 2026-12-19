'use client'

import { Send } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { ChatMessageItem } from '@/components/chat-message'
import { getDisplayErrorMessage } from '@/lib/error-message'
import { useChatScroll } from '@/hooks/use-chat-scroll'
import {
  useRealtimeChat,
  type ChatMessage,
} from '@/hooks/use-realtime-chat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface RealtimeChatProps {
  roomName: string
  username: string
  onMessage?: (messages: ChatMessage[]) => void
  messages?: ChatMessage[]
}

/**
 * Realtime chat component
 * @param roomName - The event ID or `event-chat-<event ID>` channel to join.
 * @param username - The username of the user
 * @param onMessage - The callback function to handle the messages. Useful if you want to store the messages in a database.
 * @param messages - The messages to display in the chat. Useful if you want to display messages from a database.
 * @returns The chat component
 */
export const RealtimeChat = ({
  roomName,
  ...props
}: RealtimeChatProps) => (
  <RealtimeChatContent key={roomName} roomName={roomName} {...props} />
)

const RealtimeChatContent = ({
  roomName,
  username,
  onMessage,
  messages: initialMessages = [],
}: RealtimeChatProps) => {
  const { containerRef, scrollToBottom } = useChatScroll()

  const {
    messages: realtimeMessages,
    sendMessage,
    connectionStatus,
  } = useRealtimeChat({
    roomName,
  })
  const [newMessage, setNewMessage] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [sendError, setSendError] = useState('')

  // Merge realtime messages with initial messages
  const allMessages = useMemo(() => {
    const uniqueMessages = new Map(
      initialMessages.map((message) => [message.id, message])
    )
    for (const message of realtimeMessages) {
      uniqueMessages.set(message.id, message)
    }
    return [...uniqueMessages.values()].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt)
    )
  }, [initialMessages, realtimeMessages])

  useEffect(() => {
    if (onMessage) {
      onMessage(allMessages)
    }
  }, [allMessages, onMessage])

  useEffect(() => {
    // Scroll to bottom whenever messages change
    scrollToBottom()
  }, [allMessages, scrollToBottom])

  const handleSendMessage = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault()
      const content = newMessage.trim()
      if (!content || isSending) return

      setIsSending(true)
      setSendError('')
      try {
        await sendMessage(content)
        setNewMessage('')
      } catch (error) {
        setSendError(getDisplayErrorMessage(error, 'Could not send message.'))
      } finally {
        setIsSending(false)
      }
    },
    [newMessage, isSending, sendMessage]
  )

  return (
    <div className="flex flex-col h-full w-full bg-background text-foreground antialiased">
      {/* Messages */}
      <div ref={containerRef} className="flex-1 overflow-y-auto p-4 space-y-4">
        {allMessages.length === 0 ? (
          <div className="text-center text-sm text-muted-foreground">
            No messages yet. Start the conversation!
          </div>
        ) : null}
        <div className="space-y-1">
          {allMessages.map((message, index) => {
            const prevMessage = index > 0 ? allMessages[index - 1] : null
            const showHeader = !prevMessage || prevMessage.user.name !== message.user.name

            return (
              <div
                key={message.id}
                className="animate-in fade-in slide-in-from-bottom-4 duration-300"
              >
                <ChatMessageItem
                  message={message}
                  isOwnMessage={message.user.name === username}
                  showHeader={showHeader}
                />
              </div>
            )
          })}
        </div>
      </div>

      <form onSubmit={handleSendMessage} className="flex w-full gap-2 border-t border-border p-4">
        <Input
          className={`rounded-full bg-background text-sm transition-all duration-300 ${
            newMessage.trim() ? 'w-[calc(100%-36px)]' : 'w-full'
          }`}
          type="text"
          value={newMessage}
          onChange={(e) => setNewMessage(e.target.value)}
          maxLength={1000}
          placeholder="Type a message..."
          disabled={isSending}
        />
        {newMessage.trim() && (
          <Button
            className="aspect-square rounded-full animate-in fade-in slide-in-from-right-4 duration-300"
            type="submit"
            disabled={isSending}
            aria-label="Send message"
          >
            <Send className="size-4" />
          </Button>
        )}
      </form>
      {sendError ? (
        <p role="alert" className="px-4 pb-3 text-sm text-destructive">
          {sendError}
        </p>
      ) : null}
      <p className="px-4 pb-3 text-xs text-muted-foreground" role="status" aria-live="polite">
        {connectionStatus === 'live'
          ? 'Live chat connected'
          : connectionStatus === 'connecting'
            ? 'Connecting to live chat. Messages can still be sent.'
            : 'Reconnecting to live chat. Messages can still be sent.'}
      </p>
    </div>
  )
}
