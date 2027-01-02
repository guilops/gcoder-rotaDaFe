-- ============================================================================
-- ROTA DA FÉ APP — Schema PostgreSQL (Neon Serverless / Postgres 15+)
-- Cole este script diretamente no SQL Editor do console do Neon.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. USUÁRIOS (Missionários, Acolhedores e Administradores/Pastores)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(120) NOT NULL,
    email           VARCHAR(160) UNIQUE NOT NULL,
    pin_hash        VARCHAR(255) NOT NULL,
    role            VARCHAR(20)  NOT NULL CHECK (role IN ('MISSIONARIO', 'ACOLHEDOR', 'ADMIN')),
    team            VARCHAR(80)  DEFAULT 'Equipe Centro',
    phone           VARCHAR(30),
    active          BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. RESGATES / FICHAS DE ACOMPANHAMENTO
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rescues (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    person_name         VARCHAR(140) NOT NULL,
    nickname            VARCHAR(80),
    person_phone        VARCHAR(30),
    mood                VARCHAR(40),
    photo_base64        TEXT,                    -- JPEG comprimido (~60KB) via canvas
    approach_location   VARCHAR(160) NOT NULL,   -- Ex: Praça da Sé, Luz, Anhangabaú
    tags                TEXT[]       DEFAULT '{}', -- Ex: {'Com mochila','Pedido de oração'}
    notes               TEXT,
    bus_line            VARCHAR(120),            -- Ex: Linha 412 - Terminal Tietê
    drop_point          VARCHAR(140),            -- Ex: Ponto da Casa de Recuperação
    eta_at              TIMESTAMPTZ,             -- Previsão de chegada
    status              VARCHAR(20)  NOT NULL DEFAULT 'ABORDAGEM'
                        CHECK (status IN (
                            'ABORDAGEM',
                            'NO_ONIBUS',
                            'CHEGOU',
                            'ACOLHIDO',
                            'NAO_CHEGOU',
                            'EVADIU'
                        )),
    missionary_id       UUID REFERENCES users(id) ON DELETE SET NULL,
    welcomer_id         UUID REFERENCES users(id) ON DELETE SET NULL,
    reunion_of_id       UUID REFERENCES rescues(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rescues_status      ON rescues(status);
CREATE INDEX IF NOT EXISTS idx_rescues_created_at  ON rescues(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rescues_name_lower  ON rescues(LOWER(person_name));
CREATE INDEX IF NOT EXISTS idx_rescues_nick_lower  ON rescues(LOWER(nickname));

-- ----------------------------------------------------------------------------
-- 3. HISTÓRICO DE EVENTOS (Linha do tempo de cada resgate)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rescue_events (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rescue_id       UUID         NOT NULL REFERENCES rescues(id) ON DELETE CASCADE,
    from_status     VARCHAR(20),
    to_status       VARCHAR(20)  NOT NULL,
    note            TEXT,
    actor_id        UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_name      VARCHAR(120),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rescue_events_rescue_id ON rescue_events(rescue_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 4. CUSTOS DA MISSÃO (Passagens, Alimentação, Roupas, Farmácia, Outros)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mission_costs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rescue_id       UUID REFERENCES rescues(id) ON DELETE SET NULL,
    category        VARCHAR(30)  NOT NULL
                    CHECK (category IN (
                        'PASSAGEM',
                        'ALIMENTACAO',
                        'ROUPAS',
                        'FARMACIA',
                        'OUTROS'
                    )),
    amount_cents    INTEGER      NOT NULL CHECK (amount_cents >= 0),
    description     VARCHAR(200) NOT NULL,
    missionary_id   UUID REFERENCES users(id) ON DELETE SET NULL,
    incurred_on     DATE         NOT NULL DEFAULT CURRENT_DATE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mission_costs_incurred_on ON mission_costs(incurred_on DESC);
CREATE INDEX IF NOT EXISTS idx_mission_costs_category    ON mission_costs(category);

-- ----------------------------------------------------------------------------
-- TRIGGER: Atualiza updated_at automaticamente na tabela rescues
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_rescues_updated_at ON rescues;
CREATE TRIGGER trg_rescues_updated_at
    BEFORE UPDATE ON rescues
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- VIEW: Resumo rápido para o painel do Admin / Prestação de contas
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_monthly_summary AS
SELECT
    DATE_TRUNC('month', r.created_at) AS month,
    COUNT(*) AS total_rescues,
    COUNT(*) FILTER (WHERE r.status = 'NO_ONIBUS')  AS in_transit,
    COUNT(*) FILTER (WHERE r.status = 'ACOLHIDO')   AS welcomed,
    COUNT(*) FILTER (WHERE r.status = 'NAO_CHEGOU') AS no_show,
    COUNT(*) FILTER (WHERE r.status = 'EVADIU')     AS left_house
FROM rescues r
GROUP BY 1
ORDER BY 1 DESC;

-- ----------------------------------------------------------------------------
-- SEED INICIAL (Opcional — ajuste senhas/PINs antes de produção!)
-- ----------------------------------------------------------------------------
-- INSERT INTO users (name, email, pin_hash, role, team, phone) VALUES
-- ('Pr. Marcos Oliveira', 'marcos@rotadafe.org', 'DEMO_PIN_1234', 'MISSIONARIO', 'Equipe Centro SP', '(11) 99999-1001'),
-- ('Irmão Daniel Souza',  'daniel@rotadafe.org', 'DEMO_PIN_2345', 'ACOLHEDOR',   'Casa de Recuperação', '(11) 99999-2002'),
-- ('Pra. Helena Costa',   'helena@rotadafe.org', 'DEMO_PIN_3456', 'ADMIN',       'Liderança Pastoral', '(11) 99999-3003');
