import type { ReactNode } from 'react';
import { formatDateTime } from '../_lib/admin-user-detail-format';
import type { AdminUserProfile } from '../_lib/admin-user-detail-types';

export function AdminUserIdentitySection({profile}:{profile:AdminUserProfile|null}) {
  if (!profile) return <p className="ar-empty">Métadonnées indisponibles pour ce compte.</p>;
  return <>
    <dl className="ar-rows">
      <ProfileField label="E-mail">{profile.email??'—'}</ProfileField>
      <ProfileField label="Identifiant">{profile.id}</ProfileField>
      <ProfileField label="Inscription · Madrid">{formatDateTime(profile.createdAt)}</ProfileField>
      <ProfileField label="Dernier accès · Madrid">{formatDateTime(profile.lastSignInAt)}</ProfileField>
      <ProfileField label="Rôle">{profile.isAdmin?'Administrateur':'Membre'}</ProfileField>
    </dl>
    <div className="ar-two">
      <MetadataPanel label="Données utilisateur" value={profile.userMetadata}/>
      <MetadataPanel label="Données de l’application" value={profile.appMetadata}/>
    </div>
  </>;
}

function ProfileField({label,children}:{label:string;children:ReactNode}) {
  return <div><dt>{label}</dt><dd className="min-w-0 break-all">{children}</dd></div>;
}

function MetadataPanel({label,value}:{label:string;value:Record<string,unknown>|null}) {
  return <details className="ar-info min-w-0">
    <summary>{label} · {value?Object.keys(value).length:0}</summary>
    {value?<pre className="mt-2 text-xs max-h-80 overflow-auto whitespace-pre-wrap break-all">{JSON.stringify(value,null,2)}</pre>:<p>Aucune donnée.</p>}
  </details>;
}
