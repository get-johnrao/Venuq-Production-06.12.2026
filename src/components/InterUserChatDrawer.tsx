import React, { useState, useEffect, useRef } from 'react';
import { useBEMS } from '../context/BEMSContext';
import { DEPARTMENT_PRESETS, DepartmentKey } from '../types';
import {
  MessageSquare,
  Send,
  X,
  Users,
  Building2,
  Clock,
  Sparkles,
  Hash,
  CheckCheck,
  ChevronRight,
  Shield,
} from 'lucide-react';

interface InterUserChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

const CHANNELS = [
  { id: '#all-banquet-ops', name: 'All Banquet Ops', desc: 'Hotel-wide coordination & shift handovers' },
  { id: '#kitchen-service', name: 'Kitchen & F&B Service', desc: 'Menu timing, guest count revisions & dietary alerts' },
  { id: '#sales-frontoffice', name: 'Sales & Front Office', desc: 'Billing, advances, guest arrivals & key handovers' },
];

const QUICK_RESPONSES = [
  'Hall Setup Complete',
  'Guest Arrived at Desk',
  'Advance Payment Collected',
  'Food Tasting Scheduled',
];

export const InterUserChatDrawer: React.FC<InterUserChatDrawerProps> = ({ isOpen, onClose }) => {
  const { currentUser, chatMessages, sendChatMessage, markChatRead, activeUnitCode, activeUnit } = useBEMS();

  const [activeChannel, setActiveChannel] = useState<string>('#all-banquet-ops');
  const [inputText, setInputText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      markChatRead();
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, markChatRead, chatMessages.length]);

  if (!isOpen) return null;

  const filteredMessages = chatMessages.filter(
    m => (m.channel === activeChannel || (!m.channel && activeChannel === '#all-banquet-ops'))
  );

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputText.trim()) return;
    sendChatMessage({
      channel: activeChannel,
      text: inputText.trim(),
    });
    setInputText('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden animate-fadeIn">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-slate-900 border-l border-slate-800 shadow-2xl flex flex-col text-slate-100 animate-slideLeft">
          {/* Header */}
          <div className="p-4 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-teal-500/20 text-teal-400 border border-teal-500/30 flex items-center justify-center">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-white tracking-wide">Inter-Desk Ops Comms</h2>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                </div>
                <p className="text-[11px] text-slate-400 font-mono">
                  {activeUnitCode} • {activeUnit.name}
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              title="Close chat drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Channel Selector Pills */}
          <div className="px-3 py-2 bg-slate-950 border-b border-slate-800 flex gap-1.5 overflow-x-auto">
            {CHANNELS.map(ch => {
              const isActive = activeChannel === ch.id;
              const msgCount = chatMessages.filter(m => m.channel === ch.id).length;
              return (
                <button
                  key={ch.id}
                  onClick={() => setActiveChannel(ch.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 shrink-0 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-teal-600 text-white font-bold shadow-xs'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                  }`}
                  title={ch.desc}
                >
                  <Hash className="w-3 h-3 opacity-70" />
                  <span>{ch.name}</span>
                  {msgCount > 0 && (
                    <span className={`text-[9px] px-1 rounded-full font-mono ${
                      isActive ? 'bg-teal-700 text-teal-100' : 'bg-slate-700 text-slate-300'
                    }`}>
                      {msgCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Message History Feed */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-slate-900/60">
            {filteredMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500 space-y-2">
                <MessageSquare className="w-8 h-8 opacity-40 text-teal-400" />
                <p className="text-xs">No entries in {activeChannel} yet.</p>
                <p className="text-[11px] text-slate-600">Start the shift briefing or post operational handover notes below.</p>
              </div>
            ) : (
              filteredMessages.map(msg => {
                const isMe = msg.senderId === currentUser?.id || msg.senderName === currentUser?.name;
                const deptPreset = msg.senderDept ? DEPARTMENT_PRESETS[msg.senderDept] : null;
                const timeStr = new Date(msg.timestamp).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true,
                });

                const isCriticalAlert =
                  msg.alertCategory === 'FP_REACK' || msg.alertCategory === 'SLA_ESCALATION';
                const isSlaReminder = msg.alertCategory === 'SLA_REMINDER';

                return (
                  <div
                    key={msg.id}
                    className={`flex gap-2.5 ${isMe && !msg.managerOnly ? 'flex-row-reverse' : 'flex-row'}`}
                  >
                    {/* Avatar */}
                    {msg.senderAvatar && !msg.managerOnly ? (
                      <img
                        src={msg.senderAvatar}
                        alt={msg.senderName}
                        className="w-7 h-7 rounded-full object-cover border border-slate-700 shrink-0 mt-0.5"
                      />
                    ) : (
                      <div className={`w-7 h-7 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5 shadow-2xs ${
                        isCriticalAlert
                          ? 'bg-rose-700 text-white border border-rose-400'
                          : isSlaReminder
                          ? 'bg-amber-600 text-white border border-amber-400'
                          : isMe
                          ? 'bg-teal-600 text-white'
                          : 'bg-slate-800 border border-slate-700 text-amber-400'
                      }`}>
                        {msg.managerOnly ? '!' : msg.senderName.charAt(0)}
                      </div>
                    )}

                    {/* Bubble Content */}
                    <div className={`max-w-[82%] space-y-1 ${isMe && !msg.managerOnly ? 'items-end' : 'items-start'}`}>
                      <div className={`flex items-center gap-1.5 text-[10px] flex-wrap ${isMe && !msg.managerOnly ? 'justify-end text-slate-400' : 'text-slate-400'}`}>
                        <span className={`font-semibold ${isCriticalAlert ? 'text-rose-300' : isSlaReminder ? 'text-amber-300' : 'text-slate-200'}`}>
                          {isMe && !msg.managerOnly ? 'You' : msg.senderName}
                        </span>
                        {msg.managerOnly && (
                          <span className="text-[9px] font-mono text-amber-300">
                            · Manager Alert
                          </span>
                        )}
                        {!msg.managerOnly && deptPreset && (
                          <span className="text-[9px] text-slate-400 font-mono">
                            · {deptPreset.role}
                          </span>
                        )}
                        <span className="text-[9px] font-mono tabular-nums">{timeStr}</span>
                      </div>

                      <div className={`p-2.5 rounded-xl text-xs leading-relaxed ${
                        isCriticalAlert
                          ? 'bg-rose-950/90 text-rose-100 border border-rose-500/60'
                          : isSlaReminder
                          ? 'bg-amber-950/80 text-amber-100 border border-amber-500/50'
                          : isMe
                          ? 'bg-teal-600 text-white rounded-tr-none shadow-sm'
                          : 'bg-slate-800 text-slate-100 rounded-tl-none border border-slate-700/80 shadow-sm'
                      }`}>
                        {msg.text}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Response Chips */}
          <div className="px-3 py-1.5 bg-slate-950 border-t border-slate-800 flex items-center gap-1.5 overflow-x-auto text-[11px]">
            <span className="text-[10px] text-slate-500 uppercase font-semibold shrink-0">Quick:</span>
            {QUICK_RESPONSES.map((qr, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  sendChatMessage({ channel: activeChannel, text: qr });
                }}
                className="px-2 py-0.5 bg-slate-800/80 hover:bg-slate-700 hover:text-white text-slate-300 rounded-md shrink-0 transition-colors text-[10px] cursor-pointer"
              >
                {qr}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form onSubmit={handleSend} className="p-3 bg-slate-950 border-t border-slate-800 flex items-center gap-2">
            <input
              type="text"
              value={inputText}
              onChange={e => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Message ${activeChannel}...`}
              className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-teal-500 transition-colors"
            />
            <button
              type="submit"
              disabled={!inputText.trim()}
              className="p-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 disabled:hover:bg-teal-600 text-white rounded-xl transition-all shadow-md shadow-teal-500/20 cursor-pointer shrink-0"
              title="Send Message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
