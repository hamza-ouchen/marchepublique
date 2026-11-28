-- These portal entries publish results or minutes. Their 2027 values are
-- display expiry dates. The public attachments were verified byte for byte.
WITH evidence(portal_id, organisation, sha256, notice_type, document_type) AS (
    VALUES
        ('961652', 'q1s', '65d1599b25861d2a06f1c89b5803bf8370374e0adfe92cd419e4d677b2ec2449',
         'resultat_definitif', 'AVIS'),
        ('955960', 'j8k', '20b3bc58392f8732725d363ebe7842e299d4a6ea480035b55de9076d4db662f3',
         'extrait_pv', 'PV')
), verified AS (
    SELECT t.reference, d.id AS document_id, e.notice_type, e.document_type
    FROM evidence e
    JOIN tenders t
      ON substring(lower(t.source_url) from '[?&]refconsultation=([0-9]+)') = e.portal_id
     AND substring(lower(t.source_url) from '[?&]orgacronyme=([^&]+)') = e.organisation
    JOIN tender_documents d ON d.reference = t.reference AND d.sha256 = e.sha256
), update_documents AS (
    UPDATE tender_documents d
    SET doc_type = v.document_type
    FROM verified v
    WHERE d.id = v.document_id AND d.doc_type IS DISTINCT FROM v.document_type
)
UPDATE tenders t
SET statut = 'clos', date_remise = NULL, heure_remise = NULL,
    extraction = COALESCE(t.extraction, '{}'::jsonb)
        || jsonb_build_object('portal_notice_type', v.notice_type),
    mis_a_jour_le = now()
FROM verified v
WHERE t.reference = v.reference
  AND (t.statut IS DISTINCT FROM 'clos'
       OR t.date_remise IS NOT NULL OR t.heure_remise IS NOT NULL
       OR (t.extraction->>'portal_notice_type') IS DISTINCT FROM v.notice_type);

UPDATE tender_documents d
SET doc_type = 'AVIS'
FROM tenders t
WHERE t.reference = d.reference
  AND t.offer_type = 'bon_de_commande'
  AND t.source_url ~ '/bdc/entreprise/consultation/show/411351/?$'
  AND d.sha256 IN (
      '625a7017aefd78fde4152f72cb1cb07b70e2a2c45134b508ccf4c226ddee6ea0',
      '3d8daf43966ec846aade1b5400bdaa9698ea58e96657c2b5702cda5afc84b39a'
  )
  AND d.doc_type IS DISTINCT FROM 'AVIS';
