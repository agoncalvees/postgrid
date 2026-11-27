<?php
$tls = [
    'verify_peer' => true,
    'verify_peer_name' => true,
    'cafile' => '/run/secrets/lab_ca',
];
$config['imap_conn_options'] = ['ssl' => $tls];
$config['smtp_conn_options'] = ['ssl' => $tls];
$config['session_name'] = 'postgrid_roundcube_' . getenv('LAB_ROUNDCUBE_ID');
$config['session_auth_name'] = $config['session_name'] . '_auth';
$config['enable_spellcheck'] = false;
