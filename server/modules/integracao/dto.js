class CreateClienteDto {
  constructor(payload = {}) {
    this.nome = String(payload.nome || "").trim();
    this.email = payload.email ? String(payload.email).trim() : null;
    this.telefone = payload.telefone ? String(payload.telefone).trim() : null;
    this.documento = payload.documento
      ? String(payload.documento).trim()
      : null;
    this.grupo_cliente_id = payload.grupo_cliente_id ?? null;
    this.endereco = payload.endereco ? String(payload.endereco).trim() : null;
    this.observacoes = payload.observacoes
      ? String(payload.observacoes).trim()
      : null;
    this.status = String(payload.status || "ativo").trim() || "ativo";
  }
}

class CreateGrupoClienteDto {
  constructor(payload = {}) {
    this.nome = String(payload.nome || "").trim();
    this.descricao = payload.descricao
      ? String(payload.descricao).trim()
      : null;
    this.status = String(payload.status || "ativo").trim() || "ativo";
  }
}

module.exports = { CreateClienteDto, CreateGrupoClienteDto };
