import styled from "styled-components";
import PopupWindow from "./PopupWindow";
import useAutoplayStore, {
  type AutoplayCatchRule,
  type AutoplayMoveLearning,
  type AutoplaySpeed,
  type AutoplayStarterChoice,
  type AutoplayTeamManagement,
  type AutoplayThoroughness,
} from "@/stores/AutoplayStore";

const Panel = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  color: #f4f6ff;
  font-family: "Outfit", sans-serif;
  max-height: 74vh;
  overflow-y: auto;
`;

const StatusBanner = styled.div<{ $active: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid ${({ $active }) => ($active ? "rgba(134, 239, 172, 0.55)" : "rgba(192, 193, 255, 0.35)")};
  background: ${({ $active }) => ($active ? "rgba(22, 101, 52, 0.28)" : "rgba(18, 22, 52, 0.72)")};
`;

const StatusText = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 13px;

  strong {
    font-size: 14px;
    color: #ffffff;
  }

  span {
    color: #c5cbe8;
    font-size: 12px;
  }
`;

const Section = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: 12px;
  background: rgba(16, 20, 46, 0.72);
  border: 1px solid rgba(192, 193, 255, 0.22);
`;

const SectionTitle = styled.h4`
  margin: 0;
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #a7edfe;
`;

const Row = styled.label`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  color: #e6e9fb;
`;

const Select = styled.select`
  background: #141838;
  color: #ffffff;
  border: 1px solid rgba(192, 193, 255, 0.45);
  border-radius: 8px;
  padding: 5px 10px;
  font-size: 13px;
`;

const NumberInput = styled.input`
  width: 78px;
  background: #141838;
  color: #ffffff;
  border: 1px solid rgba(192, 193, 255, 0.45);
  border-radius: 8px;
  padding: 4px 8px;
  font-size: 13px;
  text-align: right;
`;

const ActionBtn = styled.button<{ $primary?: boolean }>`
  padding: 7px 14px;
  border-radius: 9px;
  border: 1px solid ${({ $primary }) => ($primary ? "#86efac" : "rgba(192, 193, 255, 0.45)")};
  background: ${({ $primary }) => ($primary ? "rgba(34, 197, 94, 0.28)" : "rgba(36, 42, 86, 0.85)")};
  color: #ffffff;
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;

  &:hover {
    filter: brightness(1.12);
  }
`;

const Footer = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
`;

export const AutoplaySettingsModal = () => {
  const {
    enabled,
    pausedByManualInput,
    isSettingsOpen,
    settings,
    statusText,
    completedMilestones,
    totalMilestones,
    toggleEnabled,
    setSettingsOpen,
    updateSettings,
    resetSettings,
  } = useAutoplayStore();

  if (!isSettingsOpen) return null;

  return (
    <PopupWindow
      isOpen={isSettingsOpen}
      title="Autoplay Settings"
      messageAlign="left"
      okText="Done"
      onOk={() => setSettingsOpen(false)}
      onCancel={() => setSettingsOpen(false)}
      message={
        <Panel>
        <StatusBanner $active={enabled && !pausedByManualInput}>
          <StatusText>
            <strong>
              {enabled
                ? pausedByManualInput
                  ? "Autoplay Paused"
                  : "Autoplay Active"
                : "Autoplay Off"}
            </strong>
            <span>
              {statusText} ({completedMilestones}/{totalMilestones} milestones)
            </span>
          </StatusText>
          <ActionBtn $primary={!enabled} onClick={toggleEnabled}>
            {enabled ? "Stop" : "Start"}
          </ActionBtn>
        </StatusBanner>

        <Section>
          <SectionTitle>Pace &amp; Control</SectionTitle>
          <Row>
            <span>Pause on manual input (WASD / click)</span>
            <input
              type="checkbox"
              checked={settings.pauseOnManualInput}
              onChange={(e) =>
                updateSettings({ pauseOnManualInput: e.target.checked })
              }
            />
          </Row>
          <Row>
            <span>Auto-resume after idle (seconds, 0 = manual)</span>
            <NumberInput
              type="number"
              min={0}
              max={120}
              value={settings.autoResumeAfterIdleSeconds}
              onChange={(e) =>
                updateSettings({
                  autoResumeAfterIdleSeconds: Math.max(0, Number(e.target.value) || 0),
                })
              }
            />
          </Row>
          <Row>
            <span>Dialogue &amp; battle speed</span>
            <Select
              value={settings.speed}
              onChange={(e) =>
                updateSettings({ speed: e.target.value as AutoplaySpeed })
              }
            >
              <option value="normal">Normal</option>
              <option value="fast">Fast</option>
            </Select>
          </Row>
        </Section>

        <Section>
          <SectionTitle>Progression &amp; Play Style</SectionTitle>
          <Row>
            <span>Starter choice</span>
            <Select
              value={settings.starterChoice}
              onChange={(e) =>
                updateSettings({
                  starterChoice: e.target.value as AutoplayStarterChoice,
                })
              }
            >
              <option value="bulbasaur">Bulbasaur</option>
              <option value="charmander">Charmander</option>
              <option value="squirtle">Squirtle</option>
              <option value="random">Random</option>
            </Select>
          </Row>
          <Row>
            <span>Trainer &amp; item thoroughness</span>
            <Select
              value={settings.thoroughness}
              onChange={(e) =>
                updateSettings({
                  thoroughness: e.target.value as AutoplayThoroughness,
                })
              }
            >
              <option value="speedrun">Speedrun (minimum required)</option>
              <option value="completionist">Completionist (items &amp; trainers)</option>
            </Select>
          </Row>
        </Section>

        <Section>
          <SectionTitle>Catching &amp; Team Building</SectionTitle>
          <Row>
            <span>Catch rule</span>
            <Select
              value={settings.catchRule}
              onChange={(e) =>
                updateSettings({ catchRule: e.target.value as AutoplayCatchRule })
              }
            >
              <option value="never">Never catch</option>
              <option value="unowned">Catch unowned (Pokédex)</option>
              <option value="rare_only">Rare &amp; legendaries only</option>
            </Select>
          </Row>
          <Row>
            <span>Auto-team management</span>
            <Select
              value={settings.teamManagement}
              onChange={(e) =>
                updateSettings({
                  teamManagement: e.target.value as AutoplayTeamManagement,
                })
              }
            >
              <option value="locked">Keep current party locked</option>
              <option value="fill_empty">Auto-fill empty slots</option>
              <option value="auto_balance">Auto-balance strongest lead</option>
            </Select>
          </Row>
          <Row>
            <span>Auto-evolve Pokémon</span>
            <input
              type="checkbox"
              checked={settings.autoEvolve}
              onChange={(e) => updateSettings({ autoEvolve: e.target.checked })}
            />
          </Row>
          <Row>
            <span>Move learning (HMs always protected)</span>
            <Select
              value={settings.moveLearning}
              onChange={(e) =>
                updateSettings({
                  moveLearning: e.target.value as AutoplayMoveLearning,
                })
              }
            >
              <option value="auto_upgrade">Auto-replace weakest move</option>
              <option value="keep_current">Keep current moveset</option>
            </Select>
          </Row>
        </Section>

        <Section>
          <SectionTitle>Auto-Shopping</SectionTitle>
          <Row>
            <span>Enable Poké Mart restocking</span>
            <input
              type="checkbox"
              checked={settings.autoShopping}
              onChange={(e) =>
                updateSettings({ autoShopping: e.target.checked })
              }
            />
          </Row>
          <Row>
            <span>Minimum Pokédollar reserve</span>
            <NumberInput
              type="number"
              min={0}
              step={100}
              value={settings.shoppingReserveMoney}
              onChange={(e) =>
                updateSettings({
                  shoppingReserveMoney: Math.max(0, Number(e.target.value) || 0),
                })
              }
            />
          </Row>
          <Row>
            <span>Target Poké Balls</span>
            <NumberInput
              type="number"
              min={0}
              max={99}
              value={settings.targetPokeballs}
              onChange={(e) =>
                updateSettings({
                  targetPokeballs: Math.max(0, Math.min(99, Number(e.target.value) || 0)),
                })
              }
            />
          </Row>
          <Row>
            <span>Target Potions</span>
            <NumberInput
              type="number"
              min={0}
              max={99}
              value={settings.targetPotions}
              onChange={(e) =>
                updateSettings({
                  targetPotions: Math.max(0, Math.min(99, Number(e.target.value) || 0)),
                })
              }
            />
          </Row>
        </Section>

        <Footer>
          <ActionBtn onClick={resetSettings}>Reset Defaults</ActionBtn>
        </Footer>
      </Panel>
      }
    />
  );
};

export default AutoplaySettingsModal;
