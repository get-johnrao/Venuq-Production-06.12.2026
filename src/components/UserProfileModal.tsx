import React, { useState, useRef } from 'react';
import { useBEMS } from '../context/BEMSContext';
import { DEPARTMENT_PRESETS } from '../types';
import {
  User,
  Camera,
  X,
  Check,
  Building2,
  Shield,
  Mail,
  Phone,
  Upload,
  Trash2,
  Sparkles,
  Briefcase,
  LogOut,
  Lock,
} from 'lucide-react';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({ isOpen, onClose }) => {
  const { currentUser, updateUserProfile, updateUserCredentials, logout } = useBEMS();

  const [name, setName] = useState(currentUser?.name || '');
  const [designation, setDesignation] = useState(currentUser?.designation || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [newPassword, setNewPassword] = useState('');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(currentUser?.avatarUrl || null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen || !currentUser) return null;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);
    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a valid image file (PNG, JPG, WebP).');
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      setUploadError('Image size exceeds 3MB. Please choose a smaller photo.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const rawDataUrl = reader.result;
        // Downscale image using HTML5 Canvas to 160x160 (~10KB JPEG)
        const img = new Image();
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            const size = 160;
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              const minDim = Math.min(img.width, img.height);
              const sx = (img.width - minDim) / 2;
              const sy = (img.height - minDim) / 2;
              ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
              const compressed = canvas.toDataURL('image/jpeg', 0.82);
              setAvatarPreview(compressed);
            } else {
              setAvatarPreview(rawDataUrl.slice(0, 40000));
            }
          } catch {
            setAvatarPreview(rawDataUrl.slice(0, 40000));
          }
        };
        img.onerror = () => {
          setAvatarPreview(rawDataUrl.slice(0, 40000));
        };
        img.src = rawDataUrl;
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    setAvatarPreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setUploadError(null);

    if (newPassword && newPassword.length < 4) {
      setUploadError('New login password must be at least 4 characters.');
      return;
    }

    setIsSaving(true);
    try {
      updateUserProfile({
        name: name.trim(),
        designation: designation.trim() || undefined,
        email: email.trim(),
        phone: phone.trim(),
        avatarUrl: avatarPreview || undefined,
      });

      if (newPassword) {
        const credRes = await updateUserCredentials(currentUser.id, { password: newPassword });
        if (!credRes.success) {
          setUploadError(credRes.message);
          return;
        }
        setNewPassword('');
      }

      setFeedback('User profile and credentials updated successfully!');
      setTimeout(() => {
        setFeedback(null);
        onClose();
      }, 1200);
    } finally {
      setIsSaving(false);
    }
  };

  const deptPreset = currentUser.department ? DEPARTMENT_PRESETS[currentUser.department] : null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-fadeIn">
      <div className="bg-white border border-sky-200 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl relative animate-scaleIn text-slate-800">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          title="Close profile"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 mb-5 pb-3 border-b border-sky-100">
          <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
            <User className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              User Profile &amp; Identity Credentials
            </h2>
            <p className="text-xs text-slate-500">Manage your avatar photo, contact details, and login password</p>
          </div>
        </div>

        {feedback && (
          <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 animate-fadeIn">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {uploadError && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 animate-fadeIn">
            <X className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Avatar Photo Upload Section */}
          <div className="flex items-center gap-4 p-4 rounded-2xl bg-sky-50/60 border border-sky-200/80">
            <div className="relative group shrink-0">
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt={currentUser.name}
                  className="w-20 h-20 rounded-2xl object-cover border-2 border-teal-500 shadow-md"
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-teal-500 via-cyan-600 to-sky-700 text-white font-extrabold text-2xl flex items-center justify-center shadow-md">
                  {name.charAt(0) || currentUser.name.charAt(0)}
                </div>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute -bottom-1.5 -right-1.5 p-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl shadow-md border-2 border-white transition-transform hover:scale-110 cursor-pointer"
                title="Change Photo"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 space-y-1.5">
              <span className="text-xs font-bold text-slate-800 block">Profile Photo</span>
              <p className="text-[11px] text-slate-500 leading-tight">
                Upload a professional headshot. Visible across the header, chat room, and audit logs.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1 bg-white hover:bg-teal-50 text-teal-800 border border-teal-300 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer shadow-2xs"
                >
                  <Upload className="w-3 h-3 text-teal-600" />
                  <span>Upload Photo</span>
                </button>
                {avatarPreview && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="px-2 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                    title="Remove Photo"
                  >
                    <Trash2 className="w-3 h-3 text-rose-500" />
                    <span>Remove</span>
                  </button>
                )}
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handlePhotoUpload}
                  accept="image/png, image/jpeg, image/webp"
                  className="hidden"
                />
              </div>
            </div>
          </div>

          {/* Read-Only System Meta Chips */}
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[10px] text-slate-400 font-semibold block uppercase">Role</span>
              <span className="font-bold text-slate-800 font-mono">{currentUser.role}</span>
            </div>
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[10px] text-slate-400 font-semibold block uppercase">Department</span>
              <span className="font-bold text-slate-800 truncate block text-[11px]">
                {deptPreset ? deptPreset.label : currentUser.department || 'Banquets'}
              </span>
            </div>
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[10px] text-slate-400 font-semibold block uppercase">Unit Code</span>
              <span className="font-bold text-teal-700 font-mono">{currentUser.assignedUnitCode}</span>
            </div>
          </div>

          {/* Full Name & Designation as Separate Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. Priya Sharma"
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-sky-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-teal-500 font-medium"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1">
                Official Designation
              </label>
              <div className="relative">
                <Briefcase className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={designation}
                  onChange={e => setDesignation(e.target.value)}
                  placeholder="e.g. Banquet Sales Manager"
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-sky-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-teal-500 font-medium"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1">
                Official Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="name@yourproperty.com"
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-sky-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-teal-500 font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1">
                Direct Contact Phone
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="tel"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder="+91 98400 00000"
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-sky-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-teal-500 font-medium"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1">
              New Password (@{currentUser.username})
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="Leave blank to keep current"
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-sky-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-teal-500 font-medium"
              />
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Optional: set a new login password (min 4 chars).
            </p>
          </div>

          <div className="pt-2 flex items-center justify-between gap-2 border-t border-sky-100">
            <button
              type="button"
              onClick={() => {
                onClose();
                logout();
              }}
              className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 border border-rose-200"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-5 py-2 bg-gradient-to-r from-teal-500 to-cyan-600 hover:from-teal-600 hover:to-cyan-700 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-teal-500/20 cursor-pointer"
              >
                {isSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
