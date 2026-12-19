'use client'

import axios from 'axios'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { createClient } from '@/lib/supabase/client'

interface UseRealtimeChatProps {
  /** An event ID or its `event-chat-<id>` Supabase channel name. */
  roomName: string
}

type EventMessage = {
  id: string
  eventId: string
  senderId: string
  senderName: string
  role: 'ORGANIZER' | 'ATTENDEE' | 'SYSTEM'
  content: string
  createdAt: string
}

export interface ChatMessage {
  id: string
  content: string
  user: {
    name: string
  }
  createdAt: string
  senderId?: string
  role?: EventMessage['role']
}

const EVENT_CHAT_PREFIX = 'event-chat-'
const EVENT_MESSAGE_TYPE = 'message'

function toChatMessage(message: EventMessage): ChatMessage {
  return {
    id: message.id,
    content: message.content,
    user: { name: message.senderName },
    createdAt: message.createdAt,
    senderId: message.senderId,
    role: message.role,
  }
}

function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]) {
  const uniqueMessages = new Map(current.map((message) => [message.id, message]))
  for (const message of incoming) {
    if (message.id) uniqueMessages.set(message.id, message)
  }
  return [...uniqueMessages.values()].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  )
}

export function useRealtimeChat({ roomName }: UseRealtimeChatProps) {
  const supabase = useMemo(() => createClient(), [])
  const eventId = roomName.startsWith(EVENT_CHAT_PREFIX)
    ? roomName.slice(EVENT_CHAT_PREFIX.length)
    : roomName
  const channelName = roomName.startsWith(EVENT_CHAT_PREFIX)
    ? roomName
    : `${EVENT_CHAT_PREFIX}${roomName}`

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [isConnected, setIsConnected] = useState(false)
  const [connectionStatus, setConnectionStatus] = useState<
    'connecting' | 'live' | 'reconnecting'
  >('connecting')

  useEffect(() => {
    let active = true
    const channel = supabase
      .channel(channelName)
      .on('broadcast', { event: EVENT_MESSAGE_TYPE }, (payload) => {
        const message = payload.payload as EventMessage | undefined
        if (!message?.id || message.eventId !== eventId) return
        setMessages((current) => mergeMessages(current, [toChatMessage(message)]))
      })
      .subscribe((status) => {
        if (!active) return
        setIsConnected(status === 'SUBSCRIBED')

        if (status === 'SUBSCRIBED') {
          setConnectionStatus('live')
          // Restore messages that may have arrived while this client was offline.
          void axios
            .get<{ messages: EventMessage[] }>('/api/chat/message', {
              params: { eventId },
            })
            .then(({ data }) => {
              if (active) {
                setMessages((current) =>
                  mergeMessages(current, data.messages.map(toChatMessage))
                )
              }
            })
            .catch(() => {
              // Keep the messages already on screen if history cannot refresh.
            })
        } else if (
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          setConnectionStatus('reconnecting')
        }
      })

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [channelName, eventId, supabase])

  const sendMessage = useCallback(
    async (content: string) => {
      const trimmedContent = content.trim()
      if (!trimmedContent) return

      const { data } = await axios.post<{ message: EventMessage }>(
        '/api/chat/message',
        { eventId, content: trimmedContent }
      )
      setMessages((current) =>
        mergeMessages(current, [toChatMessage(data.message)])
      )
    },
    [eventId]
  )

  return { messages, sendMessage, isConnected, connectionStatus }
}
