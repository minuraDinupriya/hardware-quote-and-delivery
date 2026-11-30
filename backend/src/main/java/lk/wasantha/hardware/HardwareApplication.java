package lk.wasantha.hardware;

import java.time.Clock;
import java.time.ZoneId;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class HardwareApplication {
    public static void main(String[] args) {
        SpringApplication.run(HardwareApplication.class, args);
    }

    @Bean
    Clock shopClock() {
        return Clock.system(ZoneId.of("Asia/Colombo"));
    }
}
