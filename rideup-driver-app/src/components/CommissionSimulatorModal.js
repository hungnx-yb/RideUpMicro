import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { apiService } from '../services/apiService';

const ORANGE = '#f97316';
const round2 = (v) => Math.round(Number(v) * 100) / 100;
const formatVnd = (v) => `${Math.round(Number(v) || 0).toLocaleString('vi-VN')}đ`;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

// Tham số dự phòng (đơn vị %) khi chưa tải được cấu hình
const DEFAULT_POLICY = {
  baseRate: 18, minRate: 12, maxRate: 25,
  ratingBenchmark: 4.5, ratingStep: 2,
  reputationBenchmark: 80, reputationStep: 1,
  minAcceptScore: 50,
};

function toPolicy(c) {
  if (!c) return DEFAULT_POLICY;
  return {
    baseRate: round2(Number(c.baseRate ?? 0.18) * 100),
    minRate: round2(Number(c.minRate ?? 0.12) * 100),
    maxRate: round2(Number(c.maxRate ?? 0.25) * 100),
    ratingBenchmark: Number(c.ratingBenchmark ?? 4.5),
    ratingStep: round2(Number(c.ratingStep ?? 0.02) * 100),
    reputationBenchmark: Number(c.reputationBenchmark ?? 80),
    reputationStep: round2(Number(c.reputationStep ?? 0.01) * 100),
    minAcceptScore: Number(c.minAcceptScore ?? 50),
  };
}

/** Cùng công thức với CommissionService ở backend và trang admin */
function simulateRate(p, rating, reputation) {
  const deltaRating = (rating - p.ratingBenchmark) * p.ratingStep;
  const deltaReputation = ((reputation - p.reputationBenchmark) / 10) * p.reputationStep;
  const applied = p.baseRate - deltaRating - deltaReputation;
  const final = clamp(applied, p.minRate, p.maxRate);
  return { applied: round2(applied), final: round2(final), deltaRating: round2(deltaRating), deltaReputation: round2(deltaReputation) };
}

const signed = (delta) => (delta >= 0 ? `− ${delta}%` : `+ ${Math.abs(delta)}%`);
// Giảm hoa hồng (−) có lợi cho tài xế: xanh; tăng (+): đỏ
const deltaColor = (delta) => (delta > 0 ? '#16a34a' : delta < 0 ? '#dc2626' : '#64748B');

function Stepper({ label, valueText, value, min, max, step, onChange }) {
  const trackRef = useRef(null);
  const geo = useRef({ x: 0, w: 1 });
  const percent = ((value - min) / (max - min)) * 100;

  const setFromPageX = (pageX) => {
    const ratio = clamp((pageX - geo.current.x) / geo.current.w, 0, 1);
    const raw = min + ratio * (max - min);
    onChange(round2(clamp(Math.round(raw / step) * step, min, max)));
  };
  const onGrant = (e) => {
    const pageX = e.nativeEvent.pageX;
    trackRef.current?.measure((_x, _y, w, _h, px) => {
      geo.current = { x: px, w: w || 1 };
      setFromPageX(pageX);
    });
  };
  const nudge = (dir) => onChange(round2(clamp(value + dir * step, min, max)));

  return (
    <View style={styles.stepperBox}>
      <View style={styles.rowBetween}>
        <Text style={styles.stepperLabel}>{label}</Text>
        <Text style={styles.stepperValue}>{valueText}</Text>
      </View>
      <View style={styles.stepperRow}>
        <TouchableOpacity style={styles.stepBtn} onPress={() => nudge(-1)}><Ionicons name="remove" size={18} color={ORANGE} /></TouchableOpacity>
        <View
          ref={trackRef}
          style={styles.touchArea}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={onGrant}
          onResponderMove={(e) => setFromPageX(e.nativeEvent.pageX)}
        >
          <View pointerEvents="none" style={styles.track}>
            <View style={[styles.trackFill, { width: `${percent}%` }]} />
          </View>
          <View pointerEvents="none" style={[styles.thumb, { left: `${percent}%` }]} />
        </View>
        <TouchableOpacity style={styles.stepBtn} onPress={() => nudge(1)}><Ionicons name="add" size={18} color={ORANGE} /></TouchableOpacity>
      </View>
    </View>
  );
}

export default function CommissionSimulatorModal({ visible, onClose, currentRating = 5, currentReputation = 80 }) {
  const [policy, setPolicy] = useState(DEFAULT_POLICY);
  const [loading, setLoading] = useState(false);
  const [rating, setRating] = useState(5);
  const [reputation, setReputation] = useState(80);

  useEffect(() => {
    if (!visible) return;
    setRating(round2(clamp(Number(currentRating) || 5, 1, 5)));
    setReputation(clamp(Math.round(Number(currentReputation) || 80), 0, 100));
    setLoading(true);
    apiService.getCommissionPolicy()
      .then((res) => setPolicy(toPolicy(res?.data?.result)))
      .catch(() => setPolicy(DEFAULT_POLICY))
      .finally(() => setLoading(false));
  }, [visible, currentRating, currentReputation]);

  const sim = useMemo(() => simulateRate(policy, rating, reputation), [policy, rating, reputation]);
  const current = useMemo(
    () => simulateRate(policy, Number(currentRating) || 5, Number(currentReputation) || 80),
    [policy, currentRating, currentReputation],
  );
  const fee = Math.round((100000 * sim.final) / 100);


  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}><Ionicons name="arrow-back" size={22} color="#0F172A" /></TouchableOpacity>
          <Text style={styles.headerTitle}>Điểm và hoa hồng</Text>
          <View style={{ width: 36 }} />
        </View>

        {loading ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={ORANGE} />
        ) : (
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.currentBox}>
              <Text style={styles.currentLabel}>Hoa hồng hiện tại của bạn</Text>
              <Text style={styles.currentValue}>{current.final}%</Text>
              <View style={styles.starsRow}>
                <Text style={styles.bold}>{Number(currentRating).toFixed(1)}/5  </Text>
                <Ionicons name="star" size={18} color="#FACC15" />
                <Text style={styles.muted}>  · {currentReputation} điểm uy tín</Text>
              </View>
            </View>

            <View style={styles.simHeading}>
              <View style={styles.simHeadingIcon}>
                <Ionicons name="calculator" size={18} color="#fff" />
              </View>
              <Text style={styles.simHeadingText}>Mô phỏng hoa hồng</Text>
            </View>

            <Stepper
              label="Đánh giá sao" valueText={<>{rating.toFixed(1)} <Text style={styles.star}>★</Text></>}
              value={rating} min={1} max={5} step={0.1} onChange={setRating}
            />
            <Stepper
              label="Điểm uy tín" valueText={`${reputation} điểm`}
              value={reputation} min={0} max={100} step={1} onChange={setReputation}
            />

            <View style={styles.resultBox}>
              <View style={styles.rowBetween}>
                <Text style={styles.resultTitle}>Hoa hồng dự kiến</Text>
              </View>
              <View style={styles.resultRow}>
                <Text style={styles.resultValue}>{sim.final}%</Text>
                {sim.applied !== sim.final ? <Text style={styles.strike}>{sim.applied}%</Text> : null}
              </View>
              <View style={styles.breakdown}>
                <View style={styles.rowBetween}><Text style={styles.muted}>Mức cơ sở</Text><Text style={styles.bold}>{policy.baseRate}%</Text></View>
                <View style={styles.rowBetween}>
                  <Text style={styles.muted}>Theo sao ({rating.toFixed(1)}<Text style={styles.star}>★</Text> − {policy.ratingBenchmark}<Text style={styles.star}>★</Text>)</Text>
                  <Text style={[styles.bold, { color: deltaColor(sim.deltaRating) }]}>{signed(sim.deltaRating)}</Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.muted}>Theo uy tín ({reputation} − {policy.reputationBenchmark})/10</Text>
                  <Text style={[styles.bold, { color: deltaColor(sim.deltaReputation) }]}>{signed(sim.deltaReputation)}</Text>
                </View>
                <View style={[styles.rowBetween, styles.breakdownTotal]}>
                  <Text style={styles.muted}>Giới hạn [{policy.minRate}% – {policy.maxRate}%]</Text>
                  <Text style={[styles.bold, { color: ORANGE }]}>⇒ {sim.final}%</Text>
                </View>
              </View>
            </View>

            <View style={styles.exampleBox}>
              <Text style={styles.exampleText}>
                Cuốc 100.000đ: sàn thu <Text style={styles.bold}>{formatVnd(fee)}</Text>, bạn nhận <Text style={styles.bold}>{formatVnd(100000 - fee)}</Text>.
              </Text>
              {reputation < policy.minAcceptScore ? (
                <Text style={styles.warn}>Điểm uy tín dưới {policy.minAcceptScore}: tài khoản sẽ bị khóa nhận chuyến.</Text>
              ) : null}
            </View>
          </ScrollView>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  closeBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#0F172A' },
  content: { padding: 20, paddingBottom: 40 },
  currentBox: { backgroundColor: '#fff', borderRadius: 16, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: '#E2E8F0' },
  currentLabel: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  currentValue: { fontSize: 34, fontWeight: '700', color: ORANGE, marginVertical: 4 },
  simHeading: { flexDirection: 'row', alignItems: 'center', marginTop: 24, marginBottom: 14 },
  simHeadingIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: ORANGE, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  simHeadingText: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  hint: { fontSize: 13, color: '#64748B', marginVertical: 16 },
  stepperBox: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  stepperLabel: { fontSize: 14, fontWeight: '600', color: '#334155' },
  stepperValue: { fontSize: 14, fontWeight: '700', color: ORANGE },
  stepperRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  stepBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#FFF7ED', alignItems: 'center', justifyContent: 'center' },
  touchArea: { flex: 1, height: 36, justifyContent: 'center', marginHorizontal: 12 },
  track: { height: 6, borderRadius: 3, backgroundColor: '#F1F5F9', overflow: 'hidden' },
  thumb: { position: 'absolute', width: 22, height: 22, borderRadius: 11, marginLeft: -11, backgroundColor: '#fff', borderWidth: 3, borderColor: ORANGE, elevation: 3, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  trackFill: { height: '100%', backgroundColor: ORANGE },
  starsRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  star: { color: '#FACC15' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  resultBox: { backgroundColor: '#FFF7ED', borderRadius: 16, padding: 16, marginTop: 4, borderWidth: 1, borderColor: '#FED7AA' },
  resultTitle: { fontSize: 14, fontWeight: '600', color: '#9A3412' },
  resultRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 6 },
  resultValue: { fontSize: 36, fontWeight: '700', color: ORANGE },
  strike: { marginLeft: 8, fontSize: 13, color: '#94A3B8', textDecorationLine: 'line-through' },
  breakdown: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginTop: 12, gap: 6 },
  breakdownTotal: { borderTopWidth: 1, borderTopColor: '#FFEDD5', paddingTop: 6 },
  muted: { fontSize: 12, color: '#64748B', flexShrink: 1 },
  bold: { fontWeight: '700', color: '#0F172A' },
  exampleBox: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginTop: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  exampleText: { fontSize: 13, color: '#475569' },
  warn: { marginTop: 8, fontSize: 13, fontWeight: '700', color: '#ef4444' },
});
