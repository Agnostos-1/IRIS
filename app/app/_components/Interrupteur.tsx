// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

export default function Interrupteur({
  titre, aide, actif, onChange, desactive, raisonDesactive,
}: {
  titre: string
  aide: string
  actif: boolean
  onChange: (v: boolean) => void
  desactive?: boolean
  raisonDesactive?: string
}) {
  return (
    <div style={{ minWidth: 0, opacity: desactive ? 0.5 : 1 }}>
      <button
        type="button"
        role="switch"
        aria-checked={actif}
        disabled={desactive}
        onClick={() => onChange(!actif)}
        style={{
          width: '100%', display: 'flex', alignItems: 'center',
          justifyContent: 'space-between', gap: 'var(--app-space-3)',
          background: 'transparent', border: 'none', padding: 0,
          cursor: desactive ? 'default' : 'pointer', minHeight: 0, textAlign: 'left',
        }}
      >
        <span style={{
          flex: 1, minWidth: 0, overflowWrap: 'anywhere',
          fontSize: 'var(--app-text-sm)', color: 'var(--app-text)',
        }}>
          {titre}
        </span>
        <span style={{
          flexShrink: 0, width: 42, height: 24,
          borderRadius: 'var(--app-radius-full)',
          background: actif ? 'var(--app-primary)' : 'var(--app-surface-2)',
          border: `1px solid ${actif ? 'var(--app-primary)' : 'var(--app-border-strong)'}`,
          display: 'flex', alignItems: 'center',
          justifyContent: actif ? 'flex-end' : 'flex-start',
          padding: 2, transition: 'background .15s',
        }}>
          <span style={{
            width: 18, height: 18, borderRadius: 'var(--app-radius-full)',
            background: actif ? 'var(--app-on-primary)' : 'var(--app-text-dim)',
          }} />
        </span>
      </button>
      <p style={{
        fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
        margin: '4px 0 0', lineHeight: 1.5, overflowWrap: 'anywhere',
      }}>
        {desactive && raisonDesactive ? raisonDesactive : aide}
      </p>
    </div>
  )
}
