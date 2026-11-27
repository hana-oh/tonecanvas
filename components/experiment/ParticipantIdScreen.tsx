import React, { useState } from 'react';
import { useExperimentStore } from '../../store/experimentStore';

export const ParticipantIdScreen: React.FC = () => {
  const { participantId, setParticipantId, confirmParticipantId } = useExperimentStore();
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!participantId.trim()) {
      setError('Please enter a participant ID.');
      return;
    }
    setError('');
    confirmParticipantId();
  };

  return (
    <div
      className="h-screen w-screen flex items-center justify-center"
      style={{ background: 'linear-gradient(135deg, #fefce8 0%, #fff7ed 50%, #fef3c7 100%)' }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: 400,
          padding: '48px 40px',
          background: 'rgba(255,255,255,0.85)',
          borderRadius: 16,
          border: '1px solid rgba(139,115,85,0.12)',
          boxShadow: '0 8px 32px rgba(0,0,0,0.06)',
          textAlign: 'center',
        }}
      >
        <h1
          className="font-pencil"
          style={{ fontSize: 28, color: '#292524', marginBottom: 8 }}
        >
          ToneCanvas
        </h1>
        <p style={{ fontSize: 13, color: '#78716c', marginBottom: 32 }}>
          Enter a participant ID to start the study.
        </p>

        <input
          type="text"
          value={participantId}
          onChange={(e) => {
            setParticipantId(e.target.value);
            if (error) setError('');
          }}
          placeholder="e.g. P01"
          autoFocus
          style={{
            width: '100%',
            padding: '12px 16px',
            fontSize: 16,
            borderRadius: 10,
            border: error
              ? '1.5px solid #ef4444'
              : '1.5px solid rgba(168,162,158,0.3)',
            outline: 'none',
            background: '#fff',
            color: '#292524',
            textAlign: 'center',
            letterSpacing: 1,
            transition: 'border 0.15s',
            marginBottom: 8,
          }}
          onFocus={(e) => {
            e.currentTarget.style.borderColor = '#b45309';
          }}
          onBlur={(e) => {
            e.currentTarget.style.borderColor = error
              ? '#ef4444'
              : 'rgba(168,162,158,0.3)';
          }}
        />

        {error && (
          <p style={{ fontSize: 12, color: '#ef4444', margin: '4px 0 0' }}>
            {error}
          </p>
        )}

        <button
          type="submit"
          style={{
            width: '100%',
            marginTop: 20,
            padding: '12px 0',
            fontSize: 15,
            fontWeight: 600,
            background: '#b45309',
            color: '#fff',
            border: 'none',
            borderRadius: 10,
            cursor: 'pointer',
            transition: 'background 0.15s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = '#92400e';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = '#b45309';
          }}
        >
          Start
        </button>
      </form>
    </div>
  );
};
