/**
 * Tools & Connections Service — backed by Wajo Fo OAuth Providers, Grants & MCP Servers.
 */

import {
  getOAuthConnectUrl,
  listMcpServers,
  listOAuthGrants,
  listOAuthProviders,
  revokeOAuthGrant,
} from '@/lib/foClient';
import {
  CheckStatusResponse,
  DisconnectResponse,
  StartConnectionResponse,
  ToolWithConnection,
} from '@/types/tools';

export const fetchToolsWithUserConnection = async (): Promise<ToolWithConnection[]> => {
  const [providers, grants, mcpServers] = await Promise.all([
    listOAuthProviders().catch(() => []),
    listOAuthGrants().catch(() => []),
    listMcpServers().catch(() => []),
  ]);

  const grantByProvider = new Map<string, (typeof grants)[number]>();
  for (const g of grants) {
    grantByProvider.set(g.providerId, g);
  }

  const oauthTools: ToolWithConnection[] = providers.map((p) => {
    const grant = grantByProvider.get(p.id);
    const connected = Boolean(grant && !grant.needsReconnect);
    return {
      id: p.id,
      name: p.displayName || p.name,
      slug: p.name,
      toolkit_slug: p.name,
      description: grant?.needsReconnect
        ? 'Needs reconnect in Wajo'
        : connected
          ? `Connected${grant?.accountLabel ? ` (${grant.accountLabel})` : ''}`
          : `Connect ${p.displayName || p.name} to Fo`,
      category: 'OAuth Connectors',
      logo_url: null,
      icon_url: null,
      logo_key: p.name,
      actions: [],
      status: connected ? 'connected' : 'not_connected',
      connected_label: grant?.accountLabel || null,
      connected_email: grant?.accountKey || null,
      composio_auth_config_id: null,
      composio_connected_account_id: grant?.accountKey || null,
    };
  });

  const mcpTools: ToolWithConnection[] = mcpServers.map((s, idx) => ({
    id: `mcp:${s.id || s.name || idx}`,
    name: s.name || s.id || `MCP Server ${idx + 1}`,
    slug: s.id || `mcp-${idx}`,
    toolkit_slug: 'mcp',
    description: s.url || 'Connected Remote MCP Server',
    category: 'MCP Servers',
    logo_url: null,
    icon_url: null,
    logo_key: 'mcp',
    actions: [],
    status: 'connected',
    connected_label: 'MCP Server',
    connected_email: s.url || null,
    composio_auth_config_id: null,
    composio_connected_account_id: s.id || null,
  }));

  return [...oauthTools, ...mcpTools];
};

export const startToolConnectionApi = async (
  toolId: string,
  _callbackUrl?: string
): Promise<StartConnectionResponse> => {
  const providers = await listOAuthProviders().catch(() => []);
  const matched = providers.find((p) => p.id === toolId || p.name === toolId);
  const providerName = matched?.name || toolId;
  const connectUrl = await getOAuthConnectUrl(providerName);
  return {
    success: true,
    toolId,
    toolName: matched?.displayName || providerName,
    connectUrl,
    connectionRequestId: `fo-${Date.now()}`,
    status: 'pending',
  };
};

export const checkToolConnectionStatusApi = async (
  toolId: string
): Promise<CheckStatusResponse> => {
  const grants = await listOAuthGrants();
  const grant = grants.find((g) => g.providerId === toolId);
  const isConnected = Boolean(grant && !grant.needsReconnect);
  return {
    status: isConnected ? 'connected' : 'not_connected',
    connectedEmail: grant?.accountKey || undefined,
    connectedLabel: grant?.accountLabel || undefined,
  } as CheckStatusResponse;
};

export const disconnectToolApi = async (
  toolId: string,
  accountKey?: string | null
): Promise<DisconnectResponse> => {
  if (toolId.startsWith('mcp:')) {
    return { success: false, message: 'Manage MCP servers on wajo.ai' } as DisconnectResponse;
  }
  await revokeOAuthGrant(toolId, accountKey || undefined);
  return { success: true } as DisconnectResponse;
};
