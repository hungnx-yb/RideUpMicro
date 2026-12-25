package com.rideup.locationservice.service;

import com.rideup.locationservice.entity.LocationDistanceConfig;
import com.rideup.locationservice.entity.Province;
import com.rideup.locationservice.entity.Ward;
import com.rideup.locationservice.repository.LocationDistanceConfigRepository;
import com.rideup.locationservice.repository.ProvinceRepository;
import com.rideup.locationservice.repository.WardRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestTemplate;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.ResourceAccessException;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

@Service
@RequiredArgsConstructor
@Slf4j
public class LocationDataSeeder {

    private static final List<String> OVERPASS_URLS = List.of(
            "https://overpass-api.de/api/interpreter",
            "https://overpass.kumi.systems/api/interpreter",
            "https://overpass.openstreetmap.ru/api/interpreter"
    );

    private static final long DELAY_BETWEEN_PROVINCE_MS = 2_000;
    private static final int MAX_WARD_ROUNDS = 5;
    private static final long COOLDOWN_BETWEEN_ROUNDS_MS = 60_000;
    private static final int OVERPASS_QUERY_TIMEOUT_S = 90;
    // Sau sáp nhập 2025, xã/phường/đặc khu trên OSM nằm ở admin_level=6 (level 8 chỉ còn dữ liệu cũ)
    private static final int WARD_ADMIN_LEVEL = 6;

    private final ProvinceRepository provinceRepository;
    private final WardRepository wardRepository;
    private final LocationDistanceConfigRepository distanceConfigRepository;
    private final RestTemplateBuilder restTemplateBuilder;

    @Value("${location.seeding.enabled:true}")
    private boolean seedOnStartupEnabled;

    @Value("${location.seeding.max-retries:3}")
    private int maxRetries;

    @Value("${location.seeding.initial-backoff-ms:1500}")
    private long initialBackoffMs;

    // Cả nước có 3.321 đơn vị cấp xã, chừa biên cho phần OSM chưa cập nhật
    @Value("${location.seeding.min-expected-wards:3300}")
    private long minExpectedWards;


    @EventListener(ApplicationReadyEvent.class)
    public void seedDistanceConfigs() {
        try {
            seedDistanceConfigsIfEmpty();
        } catch (Exception ex) {
            log.error("[LocationSeeder] Seeding distance configs failed: {}", ex.getMessage(), ex);
        }
    }

    private void seedDistanceConfigsIfEmpty() {
        if (distanceConfigRepository.findByProvinceIdIsNullAndIsActiveTrue().isEmpty()) {
            LocationDistanceConfig global = LocationDistanceConfig.builder()
                    .provinceId(null)
                    .maxDistanceKm(20.0)
                    .description("Cấu hình bán kính mặc định toàn quốc (Global Default)")
                    .isActive(true)
                    .build();
            distanceConfigRepository.save(global);
            log.info("[LocationSeeder] Seeded Global Default distance config (20 km)");
        }

        // Cấu hình ghi đè mẫu theo tài liệu: Hà Nội (10km), TP.HCM (10km), Lào Cai (35km)
        seedProvinceOverrideIfMatches("Hà Nội", 10.0, "Khu vực đô thị đặc biệt Hà Nội - siết bán kính 10km");
        seedProvinceOverrideIfMatches("Hồ Chí Minh", 10.0, "Khu vực đô thị đặc biệt TP.HCM - siết bán kính 10km");
        seedProvinceOverrideIfMatches("Lào Cai", 35.0, "Tỉnh miền núi Lào Cai - mở rộng bán kính đón trả 35km");
    }

    private void seedProvinceOverrideIfMatches(String provinceKeyword, double maxKm, String description) {
        List<Province> matched = provinceRepository.getAllProvinces(provinceKeyword);
        for (Province p : matched) {
            if (!distanceConfigRepository.existsByProvinceId(p.getId())) {
                LocationDistanceConfig cfg = LocationDistanceConfig.builder()
                        .provinceId(p.getId())
                        .maxDistanceKm(maxKm)
                        .description(description)
                        .isActive(true)
                        .build();
                distanceConfigRepository.save(cfg);
                log.info("[LocationSeeder] Seeded Province Override distance config for {} ({} km)", p.getName(), maxKm);
            }
        }
    }

    @EventListener(ApplicationReadyEvent.class)
    public void seedIfEmpty() {
        if (!seedOnStartupEnabled) {
            log.info("[LocationSeeder] Startup seed is disabled by configuration.");
            return;
        }

        try {
            if (provinceRepository.count() == 0) {
                log.info("[LocationSeeder] Province table is empty – seeding provinces from Overpass API...");
                List<Province> provinces = fetchAndSaveProvinces(createHttpClient());
                log.info("[LocationSeeder] Saved {} provinces.", provinces.size());
            }

            // Chỉ bỏ qua khi dữ liệu ward đã (gần) đủ, để lần cào dở dang được bù ở lần khởi động sau
            long wardCount = wardRepository.count();
            if (wardCount >= minExpectedWards) {
                log.info("[LocationSeeder] Ward data is complete ({} wards) – skipping seed.", wardCount);
                return;
            }

            log.info("[LocationSeeder] Only {}/{} wards – syncing missing wards...", wardCount, minExpectedWards);
            backfillMissingProvinceCodes();
            seedWards();
        } catch (Exception ex) {
            log.error("[LocationSeeder] Seed failed: {}", ex.getMessage(), ex);
        }
    }


    private void seedWards() throws InterruptedException {
        RestTemplate http = createHttpClient();
        List<Province> pending = provinceRepository.findAll();
        int totalSaved = 0;

        for (int round = 1; round <= MAX_WARD_ROUNDS && !pending.isEmpty(); round++) {
            if (round > 1) {
                // Overpass thường đang quá tải/giới hạn tốc độ, nghỉ lâu dần trước khi thử lại
                long cooldownMs = COOLDOWN_BETWEEN_ROUNDS_MS * (round - 1);
                log.info("[LocationSeeder] Waiting {}s before retrying {} provinces...", cooldownMs / 1000, pending.size());
                Thread.sleep(cooldownMs);
            }
            List<Province> failed = new ArrayList<>();
            for (Province province : pending) {
                try {
                    int count = fetchAndSaveWards(http, province);
                    totalSaved += count;
                    log.info("[LocationSeeder]  → {} new wards for {}", count, province.getName());
                } catch (Exception ex) {
                    failed.add(province);
                    log.warn("[LocationSeeder]  ↳ Could not fetch wards for {} (round {}): {}",
                            province.getName(), round, ex.getMessage());
                }
                Thread.sleep(DELAY_BETWEEN_PROVINCE_MS);
            }
            pending = failed;
        }

        if (!pending.isEmpty()) {
            log.error("[LocationSeeder] Wards still missing for {} provinces: {}. Restart the service to retry.",
                    pending.size(), pending.stream().map(Province::getName).toList());
        }
        log.info("[LocationSeeder] Saved {} new wards, {} in total.", totalSaved, wardRepository.count());
    }

    private RestTemplate createHttpClient() {
        return restTemplateBuilder
                .setConnectTimeout(Duration.ofSeconds(15))
                .setReadTimeout(Duration.ofSeconds(OVERPASS_QUERY_TIMEOUT_S + 10))
                .build();
    }

    private void backfillMissingProvinceCodes() {
        RestTemplate http = createHttpClient();

        String query =
                "[out:json][timeout:90];" +
                        "area[\"ISO3166-1\"=\"VN\"][admin_level=2];" +
                        "rel(area)[\"admin_level\"=\"4\"][\"boundary\"=\"administrative\"];" +
                        "out tags;";

        Map<String, Object> body = callOverpass(http, query);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> elements = (List<Map<String, Object>>) body.get("elements");
        if (elements == null || elements.isEmpty()) {
            return;
        }

        int updated = 0;
        for (Map<String, Object> element : elements) {
            @SuppressWarnings("unchecked")
            Map<String, Object> tags = (Map<String, Object>) element.get("tags");
            if (tags == null) {
                continue;
            }

            Long osmId = toLong(element.get("id"));
            String code = extractProvinceCode((String) tags.get("ISO3166-2"));
            if (osmId == null || code == null || code.isBlank()) {
                continue;
            }

            Province province = provinceRepository.findByOsmId(osmId).orElse(null);
            if (province == null) {
                continue;
            }

            if (province.getCode() == null || province.getCode().isBlank()) {
                province.setCode(code);
                provinceRepository.save(province);
                updated++;
            }
        }

        if (updated > 0) {
            log.info("[LocationSeeder] Backfilled province code for {} records.", updated);
        }
    }

    @Transactional
    public List<Province> fetchAndSaveProvinces(RestTemplate http) {
        String query =
                "[out:json][timeout:90];" +
                        "area[\"ISO3166-1\"=\"VN\"][admin_level=2];" +
                        "rel(area)[\"admin_level\"=\"4\"][\"boundary\"=\"administrative\"];" +
                        "out tags center;";

        Map<String, Object> body = callOverpass(http, query);

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> elements = (List<Map<String, Object>>) body.get("elements");
        if (elements == null || elements.isEmpty()) {
            throw new RuntimeException("Overpass returned no province elements");
        }

        List<Province> provinces = elements.stream()
                .filter(el -> el.get("tags") != null && el.get("center") != null)
                .map(el -> {
                    @SuppressWarnings("unchecked")
                    Map<String, Object> tags   = (Map<String, Object>) el.get("tags");
                    @SuppressWarnings("unchecked")
                    Map<String, Object> center = (Map<String, Object>) el.get("center");

                    String name = tags.containsKey("name:vi")
                            ? (String) tags.get("name:vi")
                            : (String) tags.get("name");

                        String isoCode = (String) tags.get("ISO3166-2");

                    return Province.builder()
                            .name(name)
                            .code(extractProvinceCode(isoCode))
                            .osmId(toLong(el.get("id")))
                            .lat(toBigDecimal(center.get("lat")))
                            .lng(toBigDecimal(center.get("lon")))
                            .build();
                })
                .sorted((a, b) -> a.getName().compareToIgnoreCase(b.getName()))
                .toList();

        return provinceRepository.saveAll(provinces);
    }


    private int fetchAndSaveWards(RestTemplate http, Province province) {
        if (province.getOsmId() == null) return 0;

        String query = String.format(
                "[out:json][timeout:%d];" +
                        "area(%d)->.provArea;" +
                        "rel(area.provArea)[\"admin_level\"=\"%d\"][\"boundary\"=\"administrative\"];" +
                        "out tags center;",
                OVERPASS_QUERY_TIMEOUT_S, toOverpassAreaId(province.getOsmId()), WARD_ADMIN_LEVEL);

        Map<String, Object> body = callOverpass(http, query);

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> elements = (List<Map<String, Object>>) body.get("elements");
        if (elements == null || elements.isEmpty()) {
            // Tỉnh nào cũng có xã/phường, kết quả rỗng nghĩa là truy vấn hỏng -> cần thử lại
            throw new IllegalStateException("Overpass returned no wards");
        }

        // Bỏ qua ward đã tồn tại (idempotent), chỉ truy vấn DB một lần cho cả tỉnh
        Set<Long> existingOsmIds = wardRepository.findExistingOsmIds(
                elements.stream().map(el -> toLong(el.get("id"))).toList());

        List<Ward> wards = elements.stream()
                .filter(el -> el.get("tags") != null && el.get("center") != null)
                .filter(el -> !existingOsmIds.contains(toLong(el.get("id"))))
                .map(el -> {
                    @SuppressWarnings("unchecked")
                    Map<String, Object> tags   = (Map<String, Object>) el.get("tags");
                    @SuppressWarnings("unchecked")
                    Map<String, Object> center = (Map<String, Object>) el.get("center");

                    String name = tags.containsKey("name:vi")
                            ? (String) tags.get("name:vi")
                            : (String) tags.get("name");
                    String displayName = (String) tags.getOrDefault("name", name);

                    return Ward.builder()
                            .name(name)
                            .displayName(displayName)
                            .osmId(toLong(el.get("id")))
                            .lat(toBigDecimal(center.get("lat")))
                            .lng(toBigDecimal(center.get("lon")))
                            .province(province)
                            .build();
                })
                .toList();

        wardRepository.saveAll(wards);
        return wards.size();
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> callOverpass(RestTemplate http, String query) {
        RuntimeException lastFailure = null;
        for (String endpoint : OVERPASS_URLS) {
            try {
                return postWithRetry(http, endpoint, query);
            } catch (RuntimeException ex) {
                lastFailure = ex;
                log.warn("[LocationSeeder] Overpass endpoint failed {}: {}", endpoint, ex.getMessage());
            }
        }

        throw new RuntimeException("All Overpass endpoints failed", lastFailure);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> postWithRetry(RestTemplate http, String endpoint, String query) {
        long backoff = initialBackoffMs;

        for (int attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                HttpHeaders headers = new HttpHeaders();
                headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);
                headers.add(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE);
                headers.add(HttpHeaders.USER_AGENT, "RideUp-LocationService/1.0");

                MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
                form.add("data", query);

                HttpEntity<MultiValueMap<String, String>> request = new HttpEntity<>(form, headers);
                Map<String, Object> response = http.postForObject(endpoint, request, Map.class);
                if (response == null) {
                    throw new RuntimeException("Empty response from Overpass");
                }
                // Overpass trả HTTP 200 kèm "remark" khi hết giờ/hết bộ nhớ, dữ liệu khi đó bị thiếu
                Object remark = response.get("remark");
                if (remark != null && remark.toString().contains("runtime error")) {
                    throw new RuntimeException("Incomplete Overpass result: " + remark);
                }
                return response;
            } catch (HttpStatusCodeException ex) {
                if (!isRetryableStatus(ex.getStatusCode().value()) || attempt == maxRetries) {
                    throw new RuntimeException("HTTP " + ex.getStatusCode().value() + " from Overpass", ex);
                }
            } catch (ResourceAccessException ex) {
                if (attempt == maxRetries) {
                    throw new RuntimeException("Timeout/network error from Overpass", ex);
                }
            }

            long jitter = ThreadLocalRandom.current().nextLong(200, 700);
            long sleepMs = backoff + jitter;
            log.warn("[LocationSeeder] Retry {}/{} after {} ms for endpoint {}", attempt, maxRetries, sleepMs, endpoint);
            sleepQuietly(sleepMs);
            backoff = Math.min(backoff * 2, 10_000);
        }

        throw new RuntimeException("Overpass request failed after retries");
    }

    private static boolean isRetryableStatus(int status) {
        return status == 408 || status == 429 || (status >= 500 && status <= 599);
    }

    private void sleepQuietly(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new RuntimeException("Thread interrupted during backoff", ex);
        }
    }


    private static Long toLong(Object val) {
        if (val == null) return null;
        if (val instanceof Long l) return l;
        if (val instanceof Integer i) return i.longValue();
        if (val instanceof Number n) return n.longValue();
        try { return Long.parseLong(val.toString()); } catch (Exception e) { return null; }
    }

    private static BigDecimal toBigDecimal(Object val) {
        if (val == null) return null;
        if (val instanceof BigDecimal bd) return bd;
        if (val instanceof Double d) return BigDecimal.valueOf(d);
        if (val instanceof Float f) return BigDecimal.valueOf(f);
        try { return new BigDecimal(val.toString()); } catch (Exception e) { return null; }
    }

    private static long toOverpassAreaId(Long relationId) {
        if (relationId == null) {
            throw new IllegalArgumentException("Province OSM relation id is required");
        }
        return 3_600_000_000L + relationId;
    }

    private static String extractProvinceCode(String isoCode) {
        if (isoCode == null || isoCode.isBlank()) {
            return null;
        }
        int dashIndex = isoCode.indexOf('-');
        if (dashIndex < 0 || dashIndex == isoCode.length() - 1) {
            return isoCode.trim();
        }
        return isoCode.substring(dashIndex + 1).trim();
    }
}
