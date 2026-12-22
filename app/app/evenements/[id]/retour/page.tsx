// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import { useParams } from 'next/navigation'
import RetourEvenement from '../../../_components/RetourEvenement'

export default function RetourPage() {
  const { id } = useParams<{ id: string }>()
  return <RetourEvenement key={id} eventId={id} />
}
